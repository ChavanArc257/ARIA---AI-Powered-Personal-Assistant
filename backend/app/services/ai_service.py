import json
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import settings


class AIService:
    """Wrapper around Ollama for LLM completions and tool calling."""

    SYSTEM_PROMPT = """You are a personal AI assistant with access to the following tools:
- calendar: Manage Google Calendar events (create, read, update, delete)
- email: Draft emails and summarize inbox
- notes: Create and search personal notes using semantic search
- tasks: Manage tasks and priorities
- search: Search the web for current information
- memory: Access long-term memory about the user's preferences and history

Be concise, helpful, and proactive. When the user asks something that requires a tool, use it.
Always confirm actions before making irreversible changes (deleting events, sending emails).
"""

    async def complete(
        self,
        prompt: str,
        system: Optional[str] = None,
        json_mode: bool = False,
    ) -> str:
        """Single-turn completion."""
        messages = [{"role": "user", "content": prompt}]
        if system:
            messages.insert(0, {"role": "system", "content": system})

        payload: Dict[str, Any] = {
            "model": settings.OLLAMA_MODEL,
            "messages": messages,
            "stream": False,
        }
        if json_mode:
            payload["format"] = "json"

        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/chat",
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
            return data["message"]["content"]

    async def chat(
        self,
        messages: List[Dict[str, str]],
        tools: Optional[List[Dict[str, Any]]] = None,
        system: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Multi-turn chat with optional tool definitions."""
        all_messages = []
        if system:
            all_messages.append({"role": "system", "content": system})
        all_messages.extend(messages)

        payload: Dict[str, Any] = {
            "model": settings.OLLAMA_MODEL,
            "messages": all_messages,
            "stream": False,
        }
        if tools:
            payload["tools"] = tools

        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/chat",
                json=payload,
            )
            response.raise_for_status()
            return response.json()

    async def embed(self, text: str) -> List[float]:
        """Generate embeddings using Ollama."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/embeddings",
                json={"model": settings.OLLAMA_EMBEDDING_MODEL, "prompt": text},
            )
            response.raise_for_status()
            return response.json()["embedding"]
