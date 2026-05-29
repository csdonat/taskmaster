import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/tasks", tags=["tasks"])


class DepBody(BaseModel):
    blocker_id: uuid.UUID
    blocked_id: uuid.UUID


@router.post("/deps", status_code=201)
async def add_dep(data: DepBody, db: AsyncSession = Depends(get_db)):
    await services.add_task_dep(db, data.blocker_id, data.blocked_id)
    return {"ok": True}


@router.delete("/deps/{blocker_id}/{blocked_id}", status_code=204)
async def remove_dep(blocker_id: uuid.UUID, blocked_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    await services.remove_task_dep(db, blocker_id, blocked_id)


@router.get("/by-project/{project_id}", response_model=list[schemas.TaskOut])
async def list_tasks(project_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    return await services.get_tasks(db, project_id)


@router.post("/", response_model=schemas.TaskOut, status_code=201)
async def create_task(data: schemas.TaskCreate, db: AsyncSession = Depends(get_db)):
    return await services.create_task(db, data)


@router.get("/{task_id}", response_model=schemas.TaskOut)
async def get_task(task_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    t = await services.get_task(db, task_id)
    if not t:
        raise HTTPException(404, "Task not found")
    return t


@router.patch("/{task_id}", response_model=schemas.TaskOut)
async def update_task(task_id: uuid.UUID, data: schemas.TaskUpdate, db: AsyncSession = Depends(get_db)):
    t = await services.update_task(db, task_id, data)
    if not t:
        raise HTTPException(404, "Task not found")
    return t


@router.delete("/{task_id}", status_code=204)
async def delete_task(task_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    ok = await services.delete_task(db, task_id)
    if not ok:
        raise HTTPException(404, "Task not found")


@router.get("/{task_id}/history", response_model=list[schemas.TaskHistoryOut])
async def get_history(task_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    return await services.get_task_history(db, task_id)


@router.post("/{task_id}/notes", response_model=schemas.TaskHistoryOut, status_code=201)
async def add_note(task_id: uuid.UUID, data: schemas.HistoryNoteCreate, db: AsyncSession = Depends(get_db)):
    entry = await services.add_task_note(db, task_id, data)
    if not entry:
        raise HTTPException(404, "Task not found")
    return entry


@router.get("/{task_id}/deps", response_model=schemas.TaskDepsOut)
async def get_deps(task_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    return await services.get_task_deps(db, task_id)
