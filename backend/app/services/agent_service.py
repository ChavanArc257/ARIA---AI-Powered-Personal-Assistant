"""
Agent: multi-step reasoning loop with tool calling.
Manages conversation history, executes tools, stores long-term memory.
"""

import json
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import Conversation, Message, User
from app.schemas.schemas import ChatRequest, ChatResponse
from app.services.ai_service import AIService
from app.services.calendar_service import CalendarService
from app.services.note_service import NoteService
from app.services.search_service import SearchService
from app.services.task_service import TaskService
from app.services.vector_service import VectorService

# Tool definitions in Ollama format
TOOLS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "search_web",
            "description": "Search the internet for current information",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "The search query"},
                    "max_results": {"type": "integer", "default": 5},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_notes",
            "description": "Search user's personal notes using semantic search",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Natural language search query"},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_task",
            "description": "Create a new task or reminder",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "priority": {"type": "string", "enum": ["low", "medium", "high", "urgent"]},
                    "due_date": {"type": "string", "description": "ISO 8601 datetime"},
                    "description": {"type": "string"},
                },
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_calendar_events",
            "description": "Get upcoming calendar events",
            "parameters": {
                "type": "object",
                "properties": {
                    "max_results": {"type": "integer", "default": 10},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_note",
            "description": "Create a new note",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "content": {"type": "string"},
                    "tags": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["title", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "recall_memory",
            "description": "Recall relevant long-term memories about the user",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string"},
                },
                "required": ["query"],
            },
        },
    },
]


class AgentService:
    MAX_TOOL_ITERATIONS = 5

    def __init__(
        self,
        db: AsyncSession,
        ai: AIService,
        vector_service: VectorService,
        note_service: NoteService,
        task_service: TaskService,
        search_service: SearchService,
        user: User,
    ):
        self.db = db
        self.ai = ai
        self.vector_service = vector_service
        self.note_service = note_service
        self.task_service = task_service
        self.search_service = search_service
        self.user = user

    async def chat(self, request: ChatRequest) -> ChatResponse:
        # Load or create conversation
        conversation = await self._get_or_create_conversation(request.conversation_id)

        # Retrieve relevant memories (RAG)
        memories = await self.vector_service.search_memory(
            query=request.message, user_id=self.user.id, limit=3
        )
        memory_context = ""
        if memories:
            memory_context = "\n\nRelevant memories about the user:\n" + "\n".join(
                f"- {m.get('content', '')}" for m in memories
            )

        # Build message history
        from sqlalchemy import select
        history_result = await self.db.execute(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(Message.created_at.asc())
            .limit(20)
        )
        history = history_result.scalars().all()

        messages = [
            {"role": m.role, "content": m.content}
            for m in history
        ]
        messages.append({"role": "user", "content": request.message})

        # Save user message
        await self._save_message(conversation.id, "user", request.message)

        # Agentic loop
        tool_calls_made = []
        sources = []
        current_messages = messages.copy()

        for _ in range(self.MAX_TOOL_ITERATIONS):
            response = await self.ai.chat(
                messages=current_messages,
                tools=TOOLS,
                system=self.ai.SYSTEM_PROMPT + memory_context,
            )

            msg = response.get("message", {})
            tool_calls = msg.get("tool_calls", [])

            if not tool_calls:
                # Final answer
                reply = msg.get("content", "")
                break

            # Execute tools
            current_messages.append({"role": "assistant", "content": msg.get("content", ""), "tool_calls": tool_calls})

            for tc in tool_calls:
                fn_name = tc.get("function", {}).get("name", "")
                args = tc.get("function", {}).get("arguments", {})
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {}

                tool_calls_made.append(fn_name)
                tool_result = await self._execute_tool(fn_name, args, sources)

                current_messages.append({
                    "role": "tool",
                    "content": json.dumps(tool_result),
                })
        else:
            reply = "I've gathered all the information. " + (msg.get("content") or "")

        # Save assistant reply
        await self._save_message(conversation.id, "assistant", reply)

        # Store interaction as memory
        await self._store_memory(request.message, reply)

        return ChatResponse(
            reply=reply,
            conversation_id=conversation.id,
            tool_calls_made=tool_calls_made,
            sources=sources,
        )

    async def _execute_tool(
        self, name: str, args: Dict[str, Any], sources: List
    ) -> Any:
        try:
            if name == "search_web":
                result = await self.search_service.search(
                    args.get("query", ""), args.get("max_results", 5)
                )
                for r in result.results:
                    sources.append({"title": r.title, "url": r.url})
                return {"summary": result.summary, "results": [r.model_dump() for r in result.results]}

            elif name == "search_notes":
                results = await self.note_service.semantic_search(
                    self.user.id, args.get("query", "")
                )
                return [{"title": r.note.title, "excerpt": r.excerpt, "score": r.score} for r in results]

            elif name == "create_task":
                from app.schemas.schemas import TaskCreate, TaskPriority
                task = await self.task_service.create(
                    self.user.id,
                    TaskCreate(
                        title=args.get("title", ""),
                        description=args.get("description"),
                        priority=TaskPriority(args.get("priority", "medium")),
                        due_date=args.get("due_date"),
                    ),
                )
                return {"created": True, "task_id": task.id, "title": task.title}

            elif name == "get_calendar_events":
                if not self.user.google_access_token:
                    return {"error": "Google Calendar not connected"}
                cal = CalendarService(self.user)
                events = await cal.get_upcoming_events(args.get("max_results", 10))
                return [e.model_dump() for e in events]

            elif name == "create_note":
                from app.schemas.schemas import NoteCreate
                note = await self.note_service.create(
                    self.user.id,
                    NoteCreate(
                        title=args.get("title", ""),
                        content=args.get("content", ""),
                        tags=args.get("tags", []),
                    ),
                )
                return {"created": True, "note_id": note.id}

            elif name == "recall_memory":
                memories = await self.vector_service.search_memory(
                    args.get("query", ""), self.user.id
                )
                return memories

            return {"error": f"Unknown tool: {name}"}

        except Exception as e:
            return {"error": str(e)}

    async def _store_memory(self, user_message: str, assistant_reply: str) -> None:
        memory_text = f"User asked: {user_message}\nAssistant replied: {assistant_reply[:300]}"
        memory_id = str(uuid.uuid4())
        await self.vector_service.upsert_memory(
            memory_id=memory_id,
            text=memory_text,
            metadata={
                "user_id": self.user.id,
                "content": memory_text,
                "type": "conversation",
            },
        )

    async def _get_or_create_conversation(self, conversation_id: Optional[int]) -> Conversation:
        if conversation_id:
            from sqlalchemy import select, and_
            result = await self.db.execute(
                select(Conversation).where(
                    and_(Conversation.id == conversation_id, Conversation.user_id == self.user.id)
                )
            )
            conv = result.scalar_one_or_none()
            if conv:
                return conv

        conv = Conversation(user_id=self.user.id, title="New conversation")
        self.db.add(conv)
        await self.db.flush()
        await self.db.refresh(conv)
        return conv

    async def _save_message(self, conversation_id: int, role: str, content: str) -> Message:
        msg = Message(conversation_id=conversation_id, role=role, content=content)
        self.db.add(msg)
        await self.db.flush()
        return msg
