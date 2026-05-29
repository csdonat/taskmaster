import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from ..database import get_db
from .. import models, schemas

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


async def _count_projects(db: AsyncSession, workspace_id: uuid.UUID) -> int:
    result = await db.execute(
        select(func.count()).select_from(models.Project).where(models.Project.workspace_id == workspace_id)
    )
    return result.scalar_one()


@router.get("/", response_model=list[schemas.WorkspaceOut])
async def list_workspaces(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Workspace).order_by(models.Workspace.created_at))
    workspaces = result.scalars().all()
    out = []
    for w in workspaces:
        wo = schemas.WorkspaceOut.model_validate(w)
        wo.project_count = await _count_projects(db, w.id)
        out.append(wo)
    return out


@router.post("/", response_model=schemas.WorkspaceOut, status_code=201)
async def create_workspace(data: schemas.WorkspaceCreate, db: AsyncSession = Depends(get_db)):
    w = models.Workspace(**data.model_dump())
    db.add(w)
    await db.commit()
    await db.refresh(w)
    wo = schemas.WorkspaceOut.model_validate(w)
    wo.project_count = 0
    return wo


@router.patch("/{workspace_id}", response_model=schemas.WorkspaceOut)
async def update_workspace(workspace_id: uuid.UUID, data: schemas.WorkspaceUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Workspace).where(models.Workspace.id == workspace_id))
    w = result.scalar_one_or_none()
    if not w:
        raise HTTPException(404, "Workspace not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(w, k, v)
    from ..models import utcnow
    w.updated_at = utcnow()
    await db.commit()
    await db.refresh(w)
    wo = schemas.WorkspaceOut.model_validate(w)
    wo.project_count = await _count_projects(db, w.id)
    return wo


@router.delete("/{workspace_id}", status_code=204)
async def delete_workspace(workspace_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Workspace).where(models.Workspace.id == workspace_id))
    w = result.scalar_one_or_none()
    if not w:
        raise HTTPException(404, "Workspace not found")
    await db.delete(w)
    await db.commit()
