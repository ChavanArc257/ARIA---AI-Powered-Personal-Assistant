from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.schemas.schemas import ChatRequest, ChatResponse
from app.services.agent_service import AgentService
from app.services.ai_service import AIService
from app.services.note_service import NoteService
from app.services.search_service import SearchService
from app.services.task_service import TaskService
from app.services.vector_service import VectorService

router = APIRouter(prefix="/api/chat", tags=["chat"])


async def get_agent(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AgentService:
    ai = AIService()
    vs = VectorService()
    note_service = NoteService(db, vs)
    task_service = TaskService(db)
    search_service = SearchService(ai)
    return AgentService(
        db=db,
        ai=ai,
        vector_service=vs,
        note_service=note_service,
        task_service=task_service,
        search_service=search_service,
        user=current_user,
    )


@router.post("/", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    agent: AgentService = Depends(get_agent),
):
    return await agent.chat(request)
