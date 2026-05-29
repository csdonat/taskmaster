import json
from datetime import datetime, timezone, timedelta
from sqlalchemy import select, func, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from . import models, schemas


def utcnow():
    return datetime.now(timezone.utc)


# ── helpers ───────────────────────────────────────────────────────────────────

def _parse_json_field(value: str | None, default=None):
    if value is None:
        return default if default is not None else []
    try:
        return json.loads(value)
    except Exception:
        return default if default is not None else []


def _dump_json_field(value) -> str | None:
    if value is None:
        return None
    return json.dumps([v.model_dump() if hasattr(v, "model_dump") else v for v in value])


def _enrich_task(task: models.Task) -> schemas.TaskOut:
    now = utcnow()
    stale_cutoff = now - timedelta(days=task.stale_threshold_days)
    is_stale = (
        task.status not in (models.TaskStatus.done, models.TaskStatus.cancelled)
        and task.last_activity_at < stale_cutoff
    )
    is_overdue = (
        task.due_date is not None
        and task.due_date < now
        and task.status not in (models.TaskStatus.done, models.TaskStatus.cancelled)
    )
    return schemas.TaskOut(
        id=task.id,
        project_id=task.project_id,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        urgency=task.urgency,
        due_date=task.due_date,
        contacts=_parse_json_field(task.contacts),
        links=_parse_json_field(task.links),
        tags=_parse_json_field(task.tags),
        stale_threshold_days=task.stale_threshold_days,
        created_at=task.created_at,
        updated_at=task.updated_at,
        last_activity_at=task.last_activity_at,
        is_stale=is_stale,
        is_overdue=is_overdue,
    )


_PRIORITY_WEIGHT = {"low": 1, "medium": 2, "high": 3, "critical": 4}
_URGENCY_WEIGHT = {"low": 1, "medium": 2, "high": 3, "immediate": 4}


def _health_score(tasks: list[models.Task]) -> float:
    """0 = critical, 100 = healthy."""
    if not tasks:
        return 100.0
    active = [t for t in tasks if t.status not in (models.TaskStatus.done, models.TaskStatus.cancelled)]
    if not active:
        return 100.0
    now = utcnow()
    penalty = 0.0
    for t in active:
        p = _PRIORITY_WEIGHT.get(t.priority.value, 2)
        u = _URGENCY_WEIGHT.get(t.urgency.value, 2)
        base = p * u  # 1–16
        if t.due_date and t.due_date < now:
            base *= 2  # overdue doubles penalty
        penalty += base
    max_penalty = len(active) * 32
    return round(max(0.0, 100.0 - (penalty / max_penalty) * 100), 1)


def _focus_score(task: models.Task) -> float:
    now = utcnow()
    score = 0.0
    if task.due_date:
        days_left = (task.due_date - now).total_seconds() / 86400
        if days_left < 0:
            score += 40
        elif days_left < 1:
            score += 30
        elif days_left < 3:
            score += 20
        elif days_left < 7:
            score += 10
    score += _URGENCY_WEIGHT.get(task.urgency.value, 2) * 8
    score += _PRIORITY_WEIGHT.get(task.priority.value, 2) * 5
    stale_cutoff = now - timedelta(days=task.stale_threshold_days)
    if task.last_activity_at < stale_cutoff:
        score += 10
    return round(score, 2)


# ── projects ──────────────────────────────────────────────────────────────────

async def get_projects(db: AsyncSession, include_archived: bool = False, workspace_id=None):
    q = select(models.Project).options(selectinload(models.Project.tasks))
    if not include_archived:
        q = q.where(models.Project.archived == False)
    if workspace_id is not None:
        q = q.where(models.Project.workspace_id == workspace_id)
    q = q.order_by(models.Project.sort_order.asc(), models.Project.created_at.desc())
    result = await db.execute(q)
    projects = result.scalars().all()

    out = []
    for p in projects:
        po = schemas.ProjectOut.model_validate(p)
        now = utcnow()
        done_tasks = [t for t in p.tasks if t.status == models.TaskStatus.done]
        todo_tasks = [t for t in p.tasks if t.status == models.TaskStatus.todo]
        # last done: most recently updated done task
        last_done = sorted(done_tasks, key=lambda t: t.updated_at, reverse=True)[0] if done_tasks else None
        # next todo: highest priority todo
        next_todo = sorted(todo_tasks, key=lambda t: _PRIORITY_WEIGHT.get(t.priority.value, 2), reverse=True)[0] if todo_tasks else None
        # last activity across all tasks
        all_activity = [t.last_activity_at for t in p.tasks if t.last_activity_at]
        last_activity = max(all_activity) if all_activity else None
        po.stats = schemas.ProjectStats(
            total=len(p.tasks),
            done=len(done_tasks),
            in_progress=sum(1 for t in p.tasks if t.status == models.TaskStatus.in_progress),
            waiting=sum(1 for t in p.tasks if t.status == models.TaskStatus.waiting),
            blocked=sum(1 for t in p.tasks if t.status == models.TaskStatus.blocked),
            todo=sum(1 for t in p.tasks if t.status == models.TaskStatus.todo),
            overdue=sum(1 for t in p.tasks if t.due_date and t.due_date < now and t.status not in (models.TaskStatus.done, models.TaskStatus.cancelled)),
            health_score=_health_score(p.tasks),
            last_activity_at=last_activity,
            last_done_title=last_done.title if last_done else None,
            next_todo_title=next_todo.title if next_todo else None,
        )
        out.append(po)
    return out


async def create_project(db: AsyncSession, data: schemas.ProjectCreate):
    p = models.Project(**data.model_dump())
    db.add(p)
    await db.commit()
    await db.refresh(p)
    po = schemas.ProjectOut.model_validate(p)
    po.stats = schemas.ProjectStats(total=0, done=0, in_progress=0, waiting=0, blocked=0, todo=0, overdue=0, health_score=100.0)
    return po


async def update_project(db: AsyncSession, project_id, data: schemas.ProjectUpdate):
    result = await db.execute(select(models.Project).where(models.Project.id == project_id))
    p = result.scalar_one_or_none()
    if not p:
        return None
    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(p, k, v)
    p.updated_at = utcnow()
    await db.commit()
    await db.refresh(p)
    return p


async def delete_project(db: AsyncSession, project_id):
    result = await db.execute(select(models.Project).where(models.Project.id == project_id))
    p = result.scalar_one_or_none()
    if not p:
        return False
    await db.delete(p)
    await db.commit()
    return True


async def reorder_projects(db: AsyncSession, project_ids: list[str]):
    for index, project_id in enumerate(project_ids):
        result = await db.execute(select(models.Project).where(models.Project.id == project_id))
        p = result.scalar_one_or_none()
        if p:
            p.sort_order = index
    await db.commit()


# ── tasks ─────────────────────────────────────────────────────────────────────

async def get_tasks(db: AsyncSession, project_id):
    q = select(models.Task).where(models.Task.project_id == project_id).order_by(models.Task.created_at.desc())
    result = await db.execute(q)
    return [_enrich_task(t) for t in result.scalars().all()]


async def create_task(db: AsyncSession, data: schemas.TaskCreate):
    task = models.Task(
        project_id=data.project_id,
        title=data.title,
        description=data.description,
        status=data.status,
        priority=data.priority,
        urgency=data.urgency,
        due_date=data.due_date,
        contacts=_dump_json_field(data.contacts),
        links=_dump_json_field(data.links),
        tags=_dump_json_field(data.tags),
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    # log creation
    entry = models.TaskHistory(
        task_id=task.id,
        entry_type="change",
        content=f"Task created with status '{task.status.value}'",
        field_name="status",
        old_value=None,
        new_value=task.status.value,
    )
    db.add(entry)
    await db.commit()
    return _enrich_task(task)


async def get_task(db: AsyncSession, task_id):
    result = await db.execute(select(models.Task).where(models.Task.id == task_id))
    t = result.scalar_one_or_none()
    return _enrich_task(t) if t else None


async def update_task(db: AsyncSession, task_id, data: schemas.TaskUpdate):
    result = await db.execute(select(models.Task).where(models.Task.id == task_id))
    task = result.scalar_one_or_none()
    if not task:
        return None

    changes = data.model_dump(exclude_none=True)
    history_entries = []

    for field, new_val in changes.items():
        old_raw = getattr(task, field)
        if field in ("contacts", "links", "tags"):
            new_raw = _dump_json_field(new_val)
            if old_raw != new_raw:
                history_entries.append(models.TaskHistory(
                    task_id=task_id,
                    entry_type="change",
                    content=f"'{field}' updated",
                    field_name=field,
                    old_value=old_raw,
                    new_value=new_raw,
                ))
                setattr(task, field, new_raw)
        else:
            new_raw = new_val.value if hasattr(new_val, "value") else str(new_val) if new_val is not None else None
            old_display = old_raw.value if hasattr(old_raw, "value") else str(old_raw) if old_raw is not None else None
            if old_display != new_raw:
                history_entries.append(models.TaskHistory(
                    task_id=task_id,
                    entry_type="change",
                    content=f"'{field}' changed from '{old_display}' to '{new_raw}'",
                    field_name=field,
                    old_value=old_display,
                    new_value=new_raw,
                ))
                setattr(task, field, new_val)

    task.updated_at = utcnow()
    task.last_activity_at = utcnow()

    for e in history_entries:
        db.add(e)
    await db.commit()
    await db.refresh(task)
    return _enrich_task(task)


async def delete_task(db: AsyncSession, task_id):
    result = await db.execute(select(models.Task).where(models.Task.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        return False
    await db.delete(t)
    await db.commit()
    return True


# ── history ───────────────────────────────────────────────────────────────────

async def get_task_history(db: AsyncSession, task_id):
    q = select(models.TaskHistory).where(models.TaskHistory.task_id == task_id).order_by(models.TaskHistory.created_at.desc())
    result = await db.execute(q)
    return result.scalars().all()


async def add_task_note(db: AsyncSession, task_id, data: schemas.HistoryNoteCreate):
    result = await db.execute(select(models.Task).where(models.Task.id == task_id))
    task = result.scalar_one_or_none()
    if not task:
        return None
    entry = models.TaskHistory(
        task_id=task_id,
        entry_type="note",
        content=data.content,
    )
    db.add(entry)
    task.last_activity_at = utcnow()
    task.updated_at = utcnow()
    await db.commit()
    await db.refresh(entry)
    return entry


# ── smart features ────────────────────────────────────────────────────────────

async def get_daily_focus(db: AsyncSession, limit: int = 20):
    q = (
        select(models.Task, models.Project.name, models.Project.color)
        .join(models.Project)
        .where(models.Task.status.notin_([models.TaskStatus.done, models.TaskStatus.cancelled]))
        .order_by(models.Task.due_date.asc().nullslast())
    )
    result = await db.execute(q)
    rows = result.all()

    focus_items = []
    for task, proj_name, proj_color in rows:
        enriched = _enrich_task(task)
        focus = schemas.FocusTaskOut(
            **enriched.model_dump(),
            project_name=proj_name,
            project_color=proj_color,
            focus_score=_focus_score(task),
        )
        focus_items.append(focus)

    focus_items.sort(key=lambda x: x.focus_score, reverse=True)
    return focus_items[:limit]


async def get_upcoming_deadlines(db: AsyncSession, days: int = 14):
    now = utcnow()
    cutoff = now + timedelta(days=days)
    q = (
        select(models.Task, models.Project.name, models.Project.color)
        .join(models.Project)
        .where(
            and_(
                models.Task.due_date.isnot(None),
                models.Task.due_date >= now,
                models.Task.due_date <= cutoff,
                models.Task.status.notin_([models.TaskStatus.done, models.TaskStatus.cancelled]),
            )
        )
        .order_by(models.Task.due_date.asc())
    )
    result = await db.execute(q)
    rows = result.all()
    return [
        schemas.DeadlineItem(
            task_id=t.id,
            task_title=t.title,
            project_id=t.project_id,
            project_name=pname,
            project_color=pcolor,
            due_date=t.due_date,
            priority=t.priority,
            urgency=t.urgency,
            status=t.status,
            days_until_due=int((t.due_date - now).total_seconds() / 86400),
        )
        for t, pname, pcolor in rows
    ]


# ── task dependencies ─────────────────────────────────────────────────────────

async def get_task_deps(db: AsyncSession, task_id) -> schemas.TaskDepsOut:
    # Tasks that block this task (this task is blocked BY them)
    q_blockers = (
        select(models.Task, models.Project.name)
        .join(models.TaskDependency, models.Task.id == models.TaskDependency.blocker_id)
        .join(models.Project, models.Task.project_id == models.Project.id)
        .where(models.TaskDependency.blocked_id == task_id)
    )
    # Tasks that this task is blocking
    q_blocking = (
        select(models.Task, models.Project.name)
        .join(models.TaskDependency, models.Task.id == models.TaskDependency.blocked_id)
        .join(models.Project, models.Task.project_id == models.Project.id)
        .where(models.TaskDependency.blocker_id == task_id)
    )
    r1 = await db.execute(q_blockers)
    r2 = await db.execute(q_blocking)
    return schemas.TaskDepsOut(
        blocked_by=[
            schemas.TaskDepSummary(id=t.id, title=t.title, status=t.status, project_id=t.project_id, project_name=pname)
            for t, pname in r1.all()
        ],
        blocking=[
            schemas.TaskDepSummary(id=t.id, title=t.title, status=t.status, project_id=t.project_id, project_name=pname)
            for t, pname in r2.all()
        ],
    )


async def add_task_dep(db: AsyncSession, blocker_id, blocked_id):
    dep = models.TaskDependency(blocker_id=blocker_id, blocked_id=blocked_id)
    db.add(dep)
    await db.commit()


async def remove_task_dep(db: AsyncSession, blocker_id, blocked_id):
    result = await db.execute(
        select(models.TaskDependency).where(
            models.TaskDependency.blocker_id == blocker_id,
            models.TaskDependency.blocked_id == blocked_id,
        )
    )
    dep = result.scalar_one_or_none()
    if dep:
        await db.delete(dep)
        await db.commit()


# ── project graph ─────────────────────────────────────────────────────────────

async def get_project_graph(db: AsyncSession) -> schemas.ProjectGraph:
    proj_result = await db.execute(
        select(models.Project).options(selectinload(models.Project.tasks)).where(models.Project.archived == False)
    )
    projects = proj_result.scalars().all()

    dep_result = await db.execute(select(models.ProjectDependency))
    deps = dep_result.scalars().all()

    nodes = [
        schemas.ProjectGraphNode(
            id=str(p.id),
            name=p.name,
            color=p.color,
            health_score=_health_score(p.tasks),
            task_count=len(p.tasks),
        )
        for p in projects
    ]
    edges = [
        schemas.ProjectGraphEdge(
            id=str(d.id),
            source=str(d.depends_on_id),
            target=str(d.dependent_id),
            label=d.label,
        )
        for d in deps
    ]
    return schemas.ProjectGraph(nodes=nodes, edges=edges)


async def add_project_dep(db: AsyncSession, data: schemas.ProjectDepCreate):
    dep = models.ProjectDependency(**data.model_dump())
    db.add(dep)
    await db.commit()
    await db.refresh(dep)
    return dep


async def remove_project_dep(db: AsyncSession, dep_id):
    result = await db.execute(select(models.ProjectDependency).where(models.ProjectDependency.id == dep_id))
    dep = result.scalar_one_or_none()
    if dep:
        await db.delete(dep)
        await db.commit()
        return True
    return False


# ── project history ───────────────────────────────────────────────────────────

async def get_project_history(db: AsyncSession, project_id, limit: int = 50):
    q = (
        select(models.TaskHistory, models.Task.title)
        .join(models.Task, models.TaskHistory.task_id == models.Task.id)
        .where(models.Task.project_id == project_id)
        .order_by(models.TaskHistory.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(q)
    return [
        schemas.ProjectActivityItem(
            task_id=h.task_id,
            task_title=title,
            entry_type=h.entry_type,
            content=h.content,
            field_name=h.field_name,
            created_at=h.created_at,
        )
        for h, title in result.all()
    ]


# ── contacts aggregation ──────────────────────────────────────────────────────

async def get_all_contacts(db: AsyncSession):
    q = (
        select(models.Task, models.Project.name, models.Project.id)
        .join(models.Project)
        .where(models.Task.contacts.isnot(None), models.Task.contacts != '[]')
    )
    result = await db.execute(q)
    rows = result.all()

    contact_map: dict[str, dict] = {}
    for task, proj_name, proj_id in rows:
        contacts = _parse_json_field(task.contacts)
        for c in contacts:
            key = (c.get('name', '').strip().lower(), (c.get('email') or '').strip().lower())
            if key not in contact_map:
                contact_map[key] = {
                    'name': c.get('name', ''),
                    'email': c.get('email') or None,
                    'tasks': [],
                }
            contact_map[key]['tasks'].append(schemas.ContactTaskRef(
                task_id=task.id,
                task_title=task.title,
                project_id=proj_id,
                project_name=proj_name,
                status=task.status,
            ))

    return [
        schemas.ContactSummary(
            name=v['name'],
            email=v['email'],
            task_count=len(v['tasks']),
            tasks=v['tasks'],
        )
        for v in sorted(contact_map.values(), key=lambda x: x['name'].lower())
    ]


# ── global activity feed ──────────────────────────────────────────────────────

async def get_global_activity(db: AsyncSession, limit: int = 100, notes_only: bool = True) -> list[schemas.GlobalActivityItem]:
    q = (
        select(models.TaskHistory, models.Task.title, models.Project.id, models.Project.name, models.Project.color)
        .join(models.Task, models.TaskHistory.task_id == models.Task.id)
        .join(models.Project, models.Task.project_id == models.Project.id)
    )
    if notes_only:
        q = q.where(models.TaskHistory.entry_type == 'note')
    q = q.order_by(models.TaskHistory.created_at.desc()).limit(limit)
    result = await db.execute(q)
    return [
        schemas.GlobalActivityItem(
            task_id=h.task_id,
            task_title=task_title,
            project_id=proj_id,
            project_name=proj_name,
            project_color=proj_color,
            entry_type=h.entry_type,
            content=h.content,
            field_name=h.field_name,
            created_at=h.created_at,
        )
        for h, task_title, proj_id, proj_name, proj_color in result.all()
    ]


# ── daily plan ────────────────────────────────────────────────────────────────

async def get_daily_plan(db: AsyncSession, plan_date: str) -> schemas.DailyPlanOut:
    result = await db.execute(
        select(models.DailyPlan).where(models.DailyPlan.plan_date == plan_date)
    )
    plan = result.scalar_one_or_none()
    if not plan:
        return schemas.DailyPlanOut(plan_date=plan_date)
    return schemas.DailyPlanOut(
        plan_date=plan.plan_date,
        today_task_ids=_parse_json_field(plan.today_task_ids, []),
        tomorrow_task_ids=_parse_json_field(plan.tomorrow_task_ids, []),
    )


async def save_daily_plan(db: AsyncSession, data: schemas.DailyPlanSave) -> schemas.DailyPlanOut:
    result = await db.execute(
        select(models.DailyPlan).where(models.DailyPlan.plan_date == data.plan_date)
    )
    plan = result.scalar_one_or_none()
    if plan:
        plan.today_task_ids = json.dumps(data.today_task_ids)
        plan.tomorrow_task_ids = json.dumps(data.tomorrow_task_ids)
    else:
        plan = models.DailyPlan(
            plan_date=data.plan_date,
            today_task_ids=json.dumps(data.today_task_ids),
            tomorrow_task_ids=json.dumps(data.tomorrow_task_ids),
        )
        db.add(plan)
    await db.commit()
    await db.refresh(plan)
    return schemas.DailyPlanOut(
        plan_date=plan.plan_date,
        today_task_ids=_parse_json_field(plan.today_task_ids, []),
        tomorrow_task_ids=_parse_json_field(plan.tomorrow_task_ids, []),
    )
