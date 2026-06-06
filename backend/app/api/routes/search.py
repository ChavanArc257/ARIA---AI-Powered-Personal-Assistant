from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.models.models import User
from app.schemas.schemas import SearchRequest, SearchResponse
from app.services.ai_service import AIService
from app.services.search_service import SearchService

router = APIRouter(prefix="/api/search", tags=["search"])


@router.post("/", response_model=SearchResponse)
async def web_search(
    request: SearchRequest,
    current_user: User = Depends(get_current_user),
):
    ai = AIService()
    search = SearchService(ai)
    return await search.search(request.query, request.max_results)
