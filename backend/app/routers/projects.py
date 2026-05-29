import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("/graph", response_model=schemas.ProjectGraph)
async def project_graph(db: AsyncSession = Depends(get_db)):
    return await services.get_project_graph(db)


@router.post("/deps", response_model=schemas.ProjectDepOut, status_code=201)
async def add_project_dep(data: schemas.ProjectDepCreate, db: AsyncSession = Depends(get_db)):
    return await services.add_project_dep(db, data)


@router.delete("/deps/{dep_id}", status_code=204)
async def remove_project_dep(dep_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    ok = await services.remove_project_dep(db, dep_id)
    if not ok:
        raise HTTPException(404, "Dependency not found")


@router.get("/", response_model=list[schemas.ProjectOut])
async def list_projects(
    include_archived: bool = False,
    workspace_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
):
    return await services.get_projects(db, include_archived, workspace_id)


@router.post("/", response_model=schemas.ProjectOut, status_code=201)
async def create_project(data: schemas.ProjectCreate, db: AsyncSession = Depends(get_db)):
    return await services.create_project(db, data)


@router.put("/reorder", status_code=204)
async def reorder_projects(data: schemas.ProjectReorder, db: AsyncSession = Depends(get_db)):
    await services.reorder_projects(db, [str(pid) for pid in data.project_ids])


@router.patch("/{project_id}", response_model=schemas.ProjectOut)
async def update_project(project_id: uuid.UUID, data: schemas.ProjectUpdate, db: AsyncSession = Depends(get_db)):
    p = await services.update_project(db, project_id, data)
    if not p:
        raise HTTPException(404, "Project not found")
    return p


@router.delete("/{project_id}", status_code=204)
async def delete_project(project_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    ok = await services.delete_project(db, project_id)
    if not ok:
        raise HTTPException(404, "Project not found")


@router.get("/{project_id}/history", response_model=list[schemas.ProjectActivityItem])
async def project_history(project_id: uuid.UUID, limit: int = 50, db: AsyncSession = Depends(get_db)):
    return await services.get_project_history(db, project_id, limit)
