from typing import List, Optional

import httpx

from app.core.config import settings
from app.schemas.schemas import SearchResponse, SearchResult
from app.services.ai_service import AIService


class SearchService:
    def __init__(self, ai_service: AIService):
        self.ai = ai_service

    async def search(self, query: str, max_results: int = 5) -> SearchResponse:
        if settings.SEARCH_PROVIDER == "tavily" and settings.TAVILY_API_KEY:
            results = await self._tavily_search(query, max_results)
        elif settings.BRAVE_SEARCH_API_KEY:
            results = await self._brave_search(query, max_results)
        else:
            return SearchResponse(
                query=query,
                summary="Search is not configured. Please set TAVILY_API_KEY or BRAVE_SEARCH_API_KEY.",
                results=[],
            )

        # Summarize results with AI
        snippets = "\n".join(
            f"[{i+1}] {r.title}: {r.snippet}" for i, r in enumerate(results)
        )
        summary = await self.ai.complete(
            f"Query: {query}\n\nSearch results:\n{snippets}\n\n"
            "Provide a concise, accurate 2-3 sentence summary answering the query. "
            "Cite sources by number [1], [2], etc."
        )

        return SearchResponse(query=query, summary=summary, results=results)

    async def _tavily_search(self, query: str, max_results: int) -> List[SearchResult]:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                "https://api.tavily.com/search",
                json={
                    "api_key": settings.TAVILY_API_KEY,
                    "query": query,
                    "max_results": max_results,
                    "search_depth": "basic",
                },
            )
            response.raise_for_status()
            data = response.json()
            return [
                SearchResult(
                    title=r.get("title", ""),
                    url=r.get("url", ""),
                    snippet=r.get("content", "")[:400],
                    published_date=r.get("published_date"),
                )
                for r in data.get("results", [])
            ]

    async def _brave_search(self, query: str, max_results: int) -> List[SearchResult]:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.get(
                "https://api.search.brave.com/res/v1/web/search",
                params={"q": query, "count": max_results},
                headers={"Accept": "application/json", "X-Subscription-Token": settings.BRAVE_SEARCH_API_KEY},
            )
            response.raise_for_status()
            data = response.json()
            return [
                SearchResult(
                    title=r.get("title", ""),
                    url=r.get("url", ""),
                    snippet=r.get("description", "")[:400],
                )
                for r in data.get("web", {}).get("results", [])
            ]
