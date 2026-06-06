from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import Task, TaskPriority, TaskStatus
from app.schemas.schemas import DailySummary, TaskCreate, TaskOut, TaskUpdate


class TaskService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, user_id: int, data: TaskCreate) -> Task:
        task = Task(
            user_id=user_id,
            title=data.title,
            description=data.description,
            priority=data.priority,
            due_date=data.due_date,
            tags=data.tags,
        )
        self.db.add(task)
        await self.db.flush()
        await self.db.refresh(task)
        return task

    async def get_all(
        self,
        user_id: int,
        status: Optional[TaskStatus] = None,
        priority: Optional[TaskPriority] = None,
    ) -> List[Task]:
        query = select(Task).where(Task.user_id == user_id)
        if status:
            query = query.where(Task.status == status)
        if priority:
            query = query.where(Task.priority == priority)
        query = query.order_by(Task.due_date.asc().nullslast(), Task.priority.desc())
        result = await self.db.execute(query)
        return list(result.scalars().all())

    async def get_by_id(self, task_id: int, user_id: int) -> Optional[Task]:
        result = await self.db.execute(
            select(Task).where(and_(Task.id == task_id, Task.user_id == user_id))
        )
        return result.scalar_one_or_none()

    async def update(self, task_id: int, user_id: int, data: TaskUpdate) -> Optional[Task]:
        task = await self.get_by_id(task_id, user_id)
        if not task:
            return None
        for field, value in data.model_dump(exclude_none=True).items():
            setattr(task, field, value)
        if data.status == TaskStatus.DONE and not task.completed_at:
            task.completed_at = datetime.now(timezone.utc)
        await self.db.flush()
        await self.db.refresh(task)
        return task

    async def delete(self, task_id: int, user_id: int) -> bool:
        task = await self.get_by_id(task_id, user_id)
        if not task:
            return False
        await self.db.delete(task)
        return True

    async def get_daily_summary(self, user_id: int) -> DailySummary:
        now = datetime.now(timezone.utc)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        today_end = today_start + timedelta(days=1)

        all_tasks = await self.get_all(user_id)
        total = len(all_tasks)
        completed = sum(1 for t in all_tasks if t.status == TaskStatus.DONE)
        in_progress = sum(1 for t in all_tasks if t.status == TaskStatus.IN_PROGRESS)
        overdue = sum(
            1 for t in all_tasks
            if t.due_date and t.due_date < now and t.status not in (TaskStatus.DONE, TaskStatus.CANCELLED)
        )
        urgent = [t for t in all_tasks if t.priority == TaskPriority.URGENT and t.status != TaskStatus.DONE]
        upcoming = [
            t for t in all_tasks
            if t.due_date and today_start <= t.due_date <= today_end and t.status != TaskStatus.DONE
        ]

        return DailySummary(
            date=now.date().isoformat(),
            total_tasks=total,
            completed=completed,
            in_progress=in_progress,
            overdue=overdue,
            urgent=[TaskOut.model_validate(t) for t in urgent[:10]],
            upcoming=[TaskOut.model_validate(t) for t in upcoming[:10]],
        )
