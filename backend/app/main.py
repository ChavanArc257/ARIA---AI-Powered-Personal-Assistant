from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.api.routes import auth, calendar_email, chat, n8n, notes, search, tasks
from app.core.config import settings
from app.core.database import engine
from app.core.redis import close_redis, get_redis
from app.models.models import Base

log = structlog.get_logger()
limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    log.info("Starting Personal AI Assistant", version=settings.APP_VERSION)

    # Create database tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Warm up Redis
    redis = await get_redis()
    await redis.ping()
    log.info("Redis connected")

    yield

    # Shutdown
    await close_redis()
    await engine.dispose()
    log.info("Shutdown complete")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Production-ready Personal AI Assistant API",
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    lifespan=lifespan,
)

# Rate limiting
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes
app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(tasks.router)
app.include_router(notes.router)
app.include_router(calendar_email.calendar_router)
app.include_router(calendar_email.email_router)
app.include_router(search.router)
app.include_router(n8n.router)


@app.get("/health")
async def health():
    return {"status": "ok", "version": settings.APP_VERSION}
