from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/smart", tags=["smart"])


@router.get("/focus", response_model=list[schemas.FocusTaskOut])
async def daily_focus(limit: int = Query(20, le=50), db: AsyncSession = Depends(get_db)):
    return await services.get_daily_focus(db, limit)


@router.get("/activity", response_model=list[schemas.GlobalActivityItem])
async def global_activity(limit: int = Query(100, le=500), notes_only: bool = Query(True), db: AsyncSession = Depends(get_db)):
    return await services.get_global_activity(db, limit, notes_only)


@router.get("/daily-plan", response_model=schemas.DailyPlanOut)
async def get_daily_plan(plan_date: str = Query(...), db: AsyncSession = Depends(get_db)):
    return await services.get_daily_plan(db, plan_date)


@router.put("/daily-plan", response_model=schemas.DailyPlanOut)
async def save_daily_plan(data: schemas.DailyPlanSave, db: AsyncSession = Depends(get_db)):
    return await services.save_daily_plan(db, data)


@router.get("/deadlines", response_model=list[schemas.DeadlineItem])
async def upcoming_deadlines(days: int = Query(14, le=60), db: AsyncSession = Depends(get_db)):
    return await services.get_upcoming_deadlines(db, days)


@router.get("/contacts", response_model=list[schemas.ContactSummary])
async def all_contacts(db: AsyncSession = Depends(get_db)):
    return await services.get_all_contacts(db)
