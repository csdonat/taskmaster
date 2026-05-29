import uuid
from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict
from .models import Priority, Urgency, TaskStatus


# ── Workspace ────────────────────────────────────────────────────────────────

class WorkspaceCreate(BaseModel):
    name: str
    icon: str = "💼"
    color: str = "#6366f1"


class WorkspaceUpdate(BaseModel):
    name: str | None = None
    icon: str | None = None
    color: str | None = None


class WorkspaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    icon: str
    color: str
    created_at: datetime
    updated_at: datetime
    project_count: int = 0


# ── Project ───────────────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    description: str | None = None
    color: str = "#6366f1"
    workspace_id: uuid.UUID | None = None


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    color: str | None = None
    archived: bool | None = None
    workspace_id: uuid.UUID | None = None
    sort_order: int | None = None


class ProjectStats(BaseModel):
    total: int
    done: int
    in_progress: int
    waiting: int
    blocked: int
    todo: int
    overdue: int
    health_score: float  # 0–100
    last_activity_at: datetime | None = None
    last_done_title: str | None = None
    next_todo_title: str | None = None


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    workspace_id: uuid.UUID | None
    name: str
    description: str | None
    color: str
    archived: bool
    sort_order: int = 0
    created_at: datetime
    updated_at: datetime
    stats: ProjectStats | None = None


# ── Task ─────────────────────────────────────────────────────────────────────

class ContactItem(BaseModel):
    name: str
    email: str | None = None


class LinkItem(BaseModel):
    label: str
    url: str


class TaskCreate(BaseModel):
    project_id: uuid.UUID
    title: str
    description: str | None = None
    status: TaskStatus = TaskStatus.todo
    priority: Priority = Priority.medium
    urgency: Urgency = Urgency.medium
    due_date: datetime | None = None
    contacts: list[ContactItem] = []
    links: list[LinkItem] = []
    tags: list[str] = []


class TaskUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: TaskStatus | None = None
    priority: Priority | None = None
    urgency: Urgency | None = None
    due_date: datetime | None = None
    contacts: list[ContactItem] | None = None
    links: list[LinkItem] | None = None
    tags: list[str] | None = None
    stale_threshold_days: int | None = None


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    project_id: uuid.UUID
    title: str
    description: str | None
    status: TaskStatus
    priority: Priority
    urgency: Urgency
    due_date: datetime | None
    contacts: list[Any] = []
    links: list[Any] = []
    tags: list[Any] = []
    stale_threshold_days: int
    created_at: datetime
    updated_at: datetime
    last_activity_at: datetime
    is_stale: bool = False
    is_overdue: bool = False


# ── History ───────────────────────────────────────────────────────────────────

class HistoryNoteCreate(BaseModel):
    content: str


class TaskHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    task_id: uuid.UUID
    entry_type: str
    content: str
    field_name: str | None
    old_value: str | None
    new_value: str | None
    created_at: datetime


# ── Dependencies ─────────────────────────────────────────────────────────────

class TaskDepSummary(BaseModel):
    id: uuid.UUID
    title: str
    status: TaskStatus
    project_id: uuid.UUID
    project_name: str = ""


class TaskDepsOut(BaseModel):
    blocked_by: list[TaskDepSummary] = []
    blocking: list[TaskDepSummary] = []


class ProjectDepCreate(BaseModel):
    dependent_id: uuid.UUID
    depends_on_id: uuid.UUID
    label: str | None = None


class ProjectDepOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    dependent_id: uuid.UUID
    depends_on_id: uuid.UUID
    label: str | None


class ProjectGraphNode(BaseModel):
    id: str
    name: str
    color: str
    health_score: float
    task_count: int


class ProjectGraphEdge(BaseModel):
    id: str
    source: str
    target: str
    label: str | None


class ProjectGraph(BaseModel):
    nodes: list[ProjectGraphNode]
    edges: list[ProjectGraphEdge]


# ── Project activity ──────────────────────────────────────────────────────────

class ProjectActivityItem(BaseModel):
    task_id: uuid.UUID
    task_title: str
    entry_type: str
    content: str
    field_name: str | None
    created_at: datetime


class GlobalActivityItem(BaseModel):
    task_id: uuid.UUID
    task_title: str
    project_id: uuid.UUID
    project_name: str
    project_color: str
    entry_type: str
    content: str
    field_name: str | None
    created_at: datetime


# ── Daily Plan ────────────────────────────────────────────────────────────────

class DailyPlanSave(BaseModel):
    plan_date: str  # YYYY-MM-DD
    today_task_ids: list[str] = []
    tomorrow_task_ids: list[str] = []


class DailyPlanOut(BaseModel):
    plan_date: str
    today_task_ids: list[str] = []
    tomorrow_task_ids: list[str] = []


# ── Smart features ────────────────────────────────────────────────────────────

class FocusTaskOut(TaskOut):
    project_name: str
    project_color: str
    focus_score: float


class DeadlineItem(BaseModel):
    task_id: uuid.UUID
    task_title: str
    project_id: uuid.UUID
    project_name: str
    project_color: str
    due_date: datetime
    priority: Priority
    urgency: Urgency
    status: TaskStatus
    days_until_due: int


class ContactTaskRef(BaseModel):
    task_id: uuid.UUID
    task_title: str
    project_id: uuid.UUID
    project_name: str
    status: TaskStatus


class ContactSummary(BaseModel):
    name: str
    email: str | None
    task_count: int
    tasks: list[ContactTaskRef]


class ProjectReorder(BaseModel):
    project_ids: list[uuid.UUID]
