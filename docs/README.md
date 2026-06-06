# Personal AI Assistant

A production-ready personal AI assistant with calendar integration, email drafting, semantic note search, web search, task management, and **n8n workflow automation** — all powered by a local Ollama LLM.

---

## Table of Contents

- [Architecture](#architecture)
- [Folder Structure](#folder-structure)
- [Quick Start](#quick-start)
- [Development (without Docker)](#development-without-docker)
- [Google OAuth Setup](#google-oauth-setup)
- [n8n Automation Setup](#n8n-automation-setup)
- [API Endpoints](#api-endpoints)
- [Database Schema](#database-schema)
- [Testing](#testing)
- [Production Hardening Checklist](#production-hardening-checklist)
- [Environment Variables Reference](#environment-variables-reference)

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  React Frontend  (Vite + TypeScript + Tailwind)           :3000  │
│  Chat │ Tasks │ Notes │ Calendar │ Email │ Search │ Automations  │
└─────────────────────────┬────────────────────────────────────────┘
                          │ JWT + REST
┌─────────────────────────▼────────────────────────────────────────┐
│  FastAPI Backend                                           :8000  │
│  Auth │ Chat/Agent │ Tasks │ Notes │ Calendar │ Email │ n8n      │
│  Rate limiting · CORS · Structured logging                        │
└──────────┬─────────────────────────┬────────────────────────────┘
           │                         │
 ┌─────────▼──────────┐   ┌─────────▼──────────────┐
 │  PostgreSQL  :5432  │   │  Qdrant  :6333          │
 │  Users/Tasks/Notes  │   │  Note embeddings        │
 │  Conversations      │   │  Long-term memory       │
 │  n8n schema         │   └─────────────────────────┘
 └─────────────────────┘
           │
 ┌─────────▼──────────┐   ┌────────────────────────┐
 │  Redis  :6379       │   │  Ollama  :11434         │
 │  Session cache      │   │  llama3.1  (chat)       │
 │  Rate limit state   │   │  nomic-embed-text       │
 └─────────────────────┘   └────────────────────────┘
           │
 ┌─────────▼──────────────────────────────────────────────────────┐
 │  n8n  :5678   — Workflow Automation Engine                      │
 │  Triggers PAI webhooks · Reads PAI API · Scheduled workflows    │
 └──────────────────────────────┬──────────────────────────────────┘
                                │
 ┌──────────────────────────────▼──────────────────────────────────┐
 │  External APIs                                                   │
 │  Google Calendar API │ Gmail API │ Tavily/Brave Search           │
 └──────────────────────────────────────────────────────────────────┘
```

---

## Folder Structure

```
personal-ai-assistant/
├── docker-compose.yml
├── .env.example
│
├── backend/
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   │       ├── 001_initial_schema.py      # Users, tasks, notes, conversations
│   │       └── 002_create_n8n_schema.py   # n8n Postgres schema
│   └── app/
│       ├── main.py                        # FastAPI app + lifespan hooks
│       ├── core/
│       │   ├── config.py                  # Pydantic settings (all env vars)
│       │   ├── database.py                # Async SQLAlchemy engine + session
│       │   ├── security.py                # JWT helpers + get_current_user
│       │   └── redis.py                   # Redis client singleton
│       ├── models/
│       │   └── models.py                  # User, Task, Note, Conversation, Message
│       ├── schemas/
│       │   └── schemas.py                 # Pydantic request/response models
│       ├── services/
│       │   ├── agent_service.py           # AI orchestrator + tool calling loop
│       │   ├── ai_service.py              # Ollama wrapper (chat + embeddings)
│       │   ├── calendar_service.py        # Google Calendar API
│       │   ├── email_service.py           # Gmail API + AI drafting
│       │   ├── n8n_service.py             # n8n REST API client + webhook verify
│       │   ├── note_service.py            # CRUD + Qdrant vector indexing
│       │   ├── search_service.py          # Tavily/Brave + AI summarization
│       │   ├── task_service.py
│       │   ├── user_service.py
│       │   └── vector_service.py          # Qdrant client + embed helpers
│       └── api/routes/
│           ├── auth.py                    # Register, login, refresh, Google OAuth
│           ├── chat.py                    # /api/chat  → AI agent
│           ├── tasks.py
│           ├── notes.py
│           ├── calendar_email.py
│           ├── search.py
│           └── n8n.py                     # Workflow mgmt + incoming webhooks
│
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── src/
│       ├── App.tsx                        # Router + auth guard
│       ├── main.tsx                       # ReactDOM + QueryClient + Toaster
│       ├── index.css                      # Tailwind + global component classes
│       ├── types/index.ts                 # All TypeScript interfaces
│       ├── services/
│       │   ├── api.ts                     # Axios + JWT refresh interceptor
│       │   └── index.ts                   # Per-domain API functions (+ n8nApi)
│       ├── store/
│       │   └── authStore.ts               # Zustand auth state + persist
│       └── components/
│           ├── common/
│           │   ├── Layout.tsx             # Sidebar navigation + outlet
│           │   ├── LoginPage.tsx
│           │   └── SearchPage.tsx
│           ├── chat/ChatPage.tsx
│           ├── tasks/TasksPage.tsx
│           ├── notes/NotesPage.tsx
│           ├── calendar/CalendarPage.tsx
│           ├── email/EmailPage.tsx
│           └── automations/
│               └── AutomationsPage.tsx    # n8n workflow UI
│
├── n8n/
│   └── workflows/
│       ├── daily_task_digest.json         # 8am scheduled task summary email
│       ├── webhook_to_task.json           # External webhook → PAI task
│       └── rss_to_notes.json             # RSS feed → PAI notes (every 6h)
│
└── docker/
    └── init.sql                           # Postgres extensions + timezone
```

---

## Quick Start

### Prerequisites

- Docker + Docker Compose v2
- Git
- (Optional) NVIDIA GPU for Ollama acceleration

### 1. Clone and configure

```bash
git clone https://github.com/yourname/personal-ai-assistant
cd personal-ai-assistant
cp .env.example .env
```

Open `.env` and fill in at minimum:

```bash
# Generate with: openssl rand -hex 32
SECRET_KEY=<random-64-char-string>
JWT_SECRET_KEY=<another-random-64-char-string>

# Optional but recommended
TAVILY_API_KEY=<your-tavily-key>          # free tier at tavily.com
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-secret>
```

### 2. Start all services

```bash
docker compose up -d
```

This starts: **backend · frontend · postgres · qdrant · redis · ollama · n8n**

### 3. Pull Ollama models (one-time, ~5 GB)

```bash
docker exec pai_ollama ollama pull llama3.1
docker exec pai_ollama ollama pull nomic-embed-text
```

### 4. Run database migrations

```bash
docker exec pai_backend alembic upgrade head
```

### 5. Open the app

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API docs | http://localhost:8000/docs *(dev only)* |
| n8n editor | http://localhost:5678 |
| Qdrant dashboard | http://localhost:6333/dashboard |

Register an account at http://localhost:3000/login and you're ready to go.

---

## Development (without Docker)

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Start only infrastructure (no backend/frontend containers)
docker compose up postgres qdrant redis ollama n8n -d

# Run the backend with hot-reload
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# Opens at http://localhost:3000, proxies /api → :8000
```

### Database migrations

```bash
cd backend

# Auto-generate a migration after changing models
alembic revision --autogenerate -m "add my new column"

# Apply all pending migrations
alembic upgrade head

# Roll back one migration
alembic downgrade -1
```

---

## Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → create a project
2. Enable the **Google Calendar API** and **Gmail API**
3. OAuth consent screen → add scopes:
   - `https://www.googleapis.com/auth/calendar`
   - `https://www.googleapis.com/auth/gmail.modify`
   - `https://www.googleapis.com/auth/gmail.send`
4. Create an **OAuth 2.0 Client ID** (type: Web application)
5. Add authorized redirect URI: `http://localhost:8000/api/auth/google/callback`
6. Copy the Client ID and Client Secret into `.env`:
   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
7. In the app, go to **Settings** → **Connect Google** to link your account

---

## n8n Automation Setup

n8n runs at **http://localhost:5678** and shares the same Postgres database (in its own `n8n` schema).

### First-time setup

1. Open http://localhost:5678 and sign in:
   - Username: value of `N8N_USER` in `.env` (default: `admin`)
   - Password: value of `N8N_PASSWORD` in `.env` (default: `changeme`)

2. Generate an API key:  
   **Settings → n8n API → Create API Key**  
   Copy it into `.env` as `N8N_API_KEY`, then restart the backend:
   ```bash
   docker compose restart backend
   ```

3. Set the webhook secret in n8n environment variables (already set via Docker):  
   `PAI_WEBHOOK_SECRET` matches `N8N_WEBHOOK_SECRET` in your `.env`.

### Importing pre-built workflows

Three ready-to-use workflows are included in `n8n/workflows/`:

| File | What it does |
|------|-------------|
| `daily_task_digest.json` | Runs at 8am daily. Fetches your PAI task summary and creates a draft digest email via the Gmail integration. |
| `webhook_to_task.json` | Exposes an n8n webhook URL. Any external system (Zapier, IFTTT, GitHub Actions) can POST to it and a PAI task is created automatically. |
| `rss_to_notes.json` | Every 6 hours, fetches the top 5 articles from an RSS feed (Hacker News by default) and saves them as searchable notes in PAI. |

**To import:**
1. In n8n, click **+ Add workflow → Import from file**
2. Select any JSON from `n8n/workflows/`
3. Configure the credentials inside each node (PAI JWT token, Gmail, etc.)
4. Click **Activate**

### How PAI ↔ n8n communicate

**PAI → n8n** (outgoing triggers):
- The Automations page lets you activate/deactivate workflows and view execution history
- PAI backend calls n8n webhook URLs to trigger workflows from within the app

**n8n → PAI** (incoming webhooks):
- n8n sends requests to PAI's webhook endpoints with a shared secret header (`X-PAI-Secret`)
- Available receiver endpoints:

| Endpoint | What n8n can do |
|----------|----------------|
| `POST /api/n8n/webhook/task-created` | Create a task in PAI from any n8n workflow |
| `POST /api/n8n/webhook/note-created` | Save a note (auto-embedded for semantic search) |
| `POST /api/n8n/webhook/notify` | Send a generic notification event to PAI |

### Creating your own workflows

Any n8n workflow can interact with PAI by:

1. Using the **HTTP Request** node to call any `/api/*` endpoint
2. Adding the PAI JWT token as an `Authorization: Bearer <token>` header
3. Sending `X-PAI-Secret: <your-secret>` when posting to webhook endpoints

---

## API Endpoints

### Auth

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login → returns JWT access + refresh tokens |
| POST | `/api/auth/refresh` | Exchange refresh token for new access token |
| GET | `/api/auth/me` | Get current authenticated user |
| GET | `/api/auth/google` | Start Google OAuth2 flow |
| GET | `/api/auth/google/callback` | Google OAuth2 callback |

### Chat / AI Agent

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/chat/` | Send a message; agent uses tools and returns a reply |

### Tasks

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/tasks/` | List tasks — filter by `status`, `priority` |
| POST | `/api/tasks/` | Create a new task |
| GET | `/api/tasks/summary` | Daily summary (totals, urgent, upcoming, overdue) |
| GET | `/api/tasks/{id}` | Get a single task |
| PATCH | `/api/tasks/{id}` | Update task fields |
| DELETE | `/api/tasks/{id}` | Delete a task |

### Notes

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/notes/` | List all notes |
| POST | `/api/notes/` | Create note (automatically embedded into Qdrant) |
| GET | `/api/notes/search?q=...` | Semantic search using vector similarity |
| GET | `/api/notes/{id}` | Get a single note |
| PATCH | `/api/notes/{id}` | Update note (re-embeds if content changes) |
| DELETE | `/api/notes/{id}` | Delete note and its vector |

### Calendar

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/calendar/events` | Upcoming Google Calendar events |
| POST | `/api/calendar/events` | Create a new event |
| PATCH | `/api/calendar/events/{id}` | Update an event |
| DELETE | `/api/calendar/events/{id}` | Delete an event |

### Email

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/email/inbox` | Inbox emails with AI summaries and priority labels |
| POST | `/api/email/draft` | Generate a professional email draft from instructions |

### Search

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/search/` | Web search with AI-generated summary and source links |

### n8n Automations

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/n8n/health` | Check if n8n is reachable |
| GET | `/api/n8n/workflows` | List all n8n workflows |
| POST | `/api/n8n/workflows/{id}/trigger` | Trigger a workflow via its webhook |
| POST | `/api/n8n/workflows/{id}/activate` | Activate a workflow |
| POST | `/api/n8n/workflows/{id}/deactivate` | Deactivate a workflow |
| GET | `/api/n8n/executions` | List recent workflow executions |
| GET | `/api/n8n/executions/{id}` | Get details of a single execution |
| POST | `/api/n8n/webhook/task-created` | *(n8n → PAI)* Create a task |
| POST | `/api/n8n/webhook/note-created` | *(n8n → PAI)* Create a note |
| POST | `/api/n8n/webhook/notify` | *(n8n → PAI)* Generic event notification |

---

## Database Schema

```sql
-- Core tables (public schema)
users          id · email · hashed_password · full_name · is_active
               google_access_token · google_refresh_token · google_token_expiry

tasks          id · user_id → users · title · description
               priority (low|medium|high|urgent) · status (todo|in_progress|done|cancelled)
               due_date · completed_at · tags (JSON)

notes          id · user_id → users · title · content · tags (JSON)
               vector_id  ← links to Qdrant point for semantic search

conversations  id · user_id → users · title

messages       id · conversation_id → conversations
               role (user|assistant|system|tool) · content
               tool_calls (JSON) · token_count

-- n8n schema (managed by n8n itself after first boot)
n8n.*          workflows · executions · credentials · settings · ...
```

**Vector storage (Qdrant)**

| Collection | Contents |
|------------|----------|
| `notes` | Note embeddings — user_id + title + content → 768-dim vector |
| `memory` | Conversation memory — summaries of past interactions per user |

---

## Testing

```bash
cd backend

# Run all unit tests
pytest

# With HTML coverage report
pytest --cov=app --cov-report=html
open htmlcov/index.html        # macOS
xdg-open htmlcov/index.html   # Linux

# Run a specific test file
pytest tests/unit/test_tasks.py -v

# Run integration tests (requires live Docker services)
pytest tests/integration/ -v
```

### Test strategy

- **Unit tests** (`tests/unit/`) — each route tested with an async DB override pointing at a test database. External services (Ollama, Qdrant, Google, n8n) are mocked. Fast, no internet required.
- **Integration tests** (`tests/integration/`) — full stack against real Docker containers. Run in CI after `docker compose up`. Covers end-to-end flows including n8n webhook delivery.
- **Coverage target** — 80%+ on all services and route handlers.

---

## Production Hardening Checklist

### Security
- [ ] Set `DEBUG=false` — disables `/docs` and `/redoc` endpoints
- [ ] Generate strong secrets: `openssl rand -hex 32` for `SECRET_KEY` and `JWT_SECRET_KEY`
- [ ] Change `N8N_PASSWORD` to a strong password
- [ ] Change `N8N_WEBHOOK_SECRET` to a random string
- [ ] Encrypt Google OAuth tokens at rest (wrap column with `EncryptedString` type)
- [ ] Add CSRF protection for OAuth callback endpoint
- [ ] Enable HTTPS with Let's Encrypt + nginx certbot

### Infrastructure
- [ ] Move Postgres, Redis, Qdrant to managed services (RDS, ElastiCache, Qdrant Cloud)
- [ ] Set strong `POSTGRES_PASSWORD` — never use default in production
- [ ] Configure automated daily Postgres backups
- [ ] Set `n8n` behind a reverse proxy with its own subdomain (`n8n.yourdomain.com`)
- [ ] Restrict n8n admin UI access to VPN or internal network only

### Observability
- [ ] Add Sentry (or similar) for error tracking in both backend and frontend
- [ ] Set up log aggregation (Grafana Loki, AWS CloudWatch, Datadog)
- [ ] Enable n8n execution data retention policy to avoid unbounded DB growth
- [ ] Add uptime monitoring for all services

### Rate limiting & abuse prevention
- [ ] Switch from per-IP to per-user rate limiting on sensitive endpoints
- [ ] Add n8n API key rotation process
- [ ] Audit which n8n workflows have access to PAI admin endpoints

---

## Environment Variables Reference

Copy `.env.example` to `.env` and fill in your values. Key variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `SECRET_KEY` | App signing secret — **change this** | `change-me` |
| `JWT_SECRET_KEY` | JWT signing secret — **change this** | `change-me-jwt` |
| `DATABASE_URL` | Async Postgres connection string | points to `postgres` container |
| `OLLAMA_MODEL` | LLM model name — swap to `mistral`, `gemma2`, `phi3` | `llama3.1` |
| `OLLAMA_EMBEDDING_MODEL` | Embedding model | `nomic-embed-text` |
| `SEARCH_PROVIDER` | `tavily` (recommended) or `brave` | `tavily` |
| `TAVILY_API_KEY` | Tavily API key — free tier at tavily.com | — |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | — |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | — |
| `N8N_USER` | n8n admin username | `admin` |
| `N8N_PASSWORD` | n8n admin password — **change this** | `changeme` |
| `N8N_WEBHOOK_SECRET` | Shared secret for PAI ↔ n8n webhooks — **change this** | `pai-webhook-secret` |
| `N8N_API_KEY` | n8n REST API key (generate from n8n UI) | — |
| `N8N_BASE_URL` | n8n base URL as seen by the backend container | `http://n8n:5678` |

See `.env.example` for the complete annotated list.
