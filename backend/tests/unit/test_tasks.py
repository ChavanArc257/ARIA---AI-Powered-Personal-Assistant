"""
Tests for the tasks API.
Run with: pytest tests/ -v --asyncio-mode=auto
"""

import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.models import User

TEST_DATABASE_URL = "postgresql+asyncpg://pai_user:pai_password@localhost:5432/pai_test"

test_engine = create_async_engine(TEST_DATABASE_URL, echo=False)
TestSessionLocal = async_sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)


@pytest.fixture(scope="session", autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def db_session():
    async with TestSessionLocal() as session:
        yield session
        await session.rollback()


@pytest.fixture
async def test_user(db_session: AsyncSession) -> User:
    user = User(
        email="test@example.com",
        hashed_password=get_password_hash("testpassword"),
        full_name="Test User",
    )
    db_session.add(user)
    await db_session.flush()
    await db_session.refresh(user)
    return user


@pytest.fixture
def auth_headers(test_user: User) -> dict:
    token = create_access_token({"sub": str(test_user.id)})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
async def client(db_session: AsyncSession):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


# ── Task tests ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_task(client: AsyncClient, auth_headers: dict):
    response = await client.post(
        "/api/tasks/",
        json={"title": "Buy groceries", "priority": "medium"},
        headers=auth_headers,
    )
    assert response.status_code == 201
    data = response.json()
    assert data["title"] == "Buy groceries"
    assert data["status"] == "todo"
    assert data["priority"] == "medium"


@pytest.mark.asyncio
async def test_list_tasks(client: AsyncClient, auth_headers: dict):
    response = await client.get("/api/tasks/", headers=auth_headers)
    assert response.status_code == 200
    assert isinstance(response.json(), list)


@pytest.mark.asyncio
async def test_update_task_status(client: AsyncClient, auth_headers: dict):
    # Create
    create_resp = await client.post(
        "/api/tasks/",
        json={"title": "Complete report"},
        headers=auth_headers,
    )
    task_id = create_resp.json()["id"]

    # Update
    update_resp = await client.patch(
        f"/api/tasks/{task_id}",
        json={"status": "done"},
        headers=auth_headers,
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["status"] == "done"
    assert update_resp.json()["completed_at"] is not None


@pytest.mark.asyncio
async def test_delete_task(client: AsyncClient, auth_headers: dict):
    create_resp = await client.post(
        "/api/tasks/",
        json={"title": "Task to delete"},
        headers=auth_headers,
    )
    task_id = create_resp.json()["id"]

    del_resp = await client.delete(f"/api/tasks/{task_id}", headers=auth_headers)
    assert del_resp.status_code == 204

    get_resp = await client.get(f"/api/tasks/{task_id}", headers=auth_headers)
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_daily_summary(client: AsyncClient, auth_headers: dict):
    response = await client.get("/api/tasks/summary", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert "total_tasks" in data
    assert "completed" in data
    assert "overdue" in data


@pytest.mark.asyncio
async def test_unauthorized_access(client: AsyncClient):
    response = await client.get("/api/tasks/")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_register_and_login(client: AsyncClient):
    # Register
    reg = await client.post(
        "/api/auth/register",
        json={"email": "newuser@example.com", "password": "securepassword123"},
    )
    assert reg.status_code == 201

    # Login
    login = await client.post(
        "/api/auth/login",
        json={"email": "newuser@example.com", "password": "securepassword123"},
    )
    assert login.status_code == 200
    assert "access_token" in login.json()

    # Duplicate registration
    dup = await client.post(
        "/api/auth/register",
        json={"email": "newuser@example.com", "password": "securepassword123"},
    )
    assert dup.status_code == 400
