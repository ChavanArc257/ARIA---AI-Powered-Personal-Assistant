// ── Auth ──────────────────────────────────────────────────────────────────────
export interface User {
  id: number
  email: string
  full_name: string | null
  is_active: boolean
  created_at: string
}

export interface TokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
}

// ── Tasks ─────────────────────────────────────────────────────────────────────
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskStatus   = 'todo' | 'in_progress' | 'done' | 'cancelled'

export interface Task {
  id: number
  user_id: number
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  due_date: string | null
  completed_at: string | null
  tags: string[]
  created_at: string
  updated_at: string
}

export interface TaskCreate {
  title: string
  description?: string
  priority?: TaskPriority
  due_date?: string
  tags?: string[]
}

export interface TaskUpdate {
  title?: string
  description?: string
  priority?: TaskPriority
  status?: TaskStatus
  due_date?: string
  tags?: string[]
}

export interface DailySummary {
  date: string
  total_tasks: number
  completed: number
  in_progress: number
  overdue: number
  urgent: Task[]
  upcoming: Task[]
}

// ── Notes ─────────────────────────────────────────────────────────────────────
export interface Note {
  id: number
  user_id: number
  title: string
  content: string
  tags: string[]
  created_at: string
  updated_at: string
}

export interface NoteCreate {
  title: string
  content: string
  tags?: string[]
}

export interface NoteUpdate {
  title?: string
  content?: string
  tags?: string[]
}

export interface NoteSearchResult {
  note: Note
  score: number
  excerpt: string
}

// ── Calendar ──────────────────────────────────────────────────────────────────
export interface CalendarEvent {
  id: string
  summary: string
  description: string | null
  start: string
  end: string
  location: string | null
  attendees: string[]
  html_link: string | null
}

export interface CalendarEventCreate {
  summary: string
  description?: string
  start: string
  end: string
  location?: string
  attendees?: string[]
  reminder_minutes?: number
}

// ── Email ─────────────────────────────────────────────────────────────────────
export type EmailCategory = 'inbox' | 'important' | 'work' | 'personal' | 'spam'

export interface EmailSummary {
  id: string
  subject: string
  from_email: string
  date: string
  summary: string
  category: EmailCategory
  priority: string
  snippet: string
}

export interface EmailDraftRequest {
  to: string[]
  instruction: string
  subject?: string
  context?: string
  tone?: string
}

export interface EmailDraftOut {
  to: string[]
  subject: string
  body: string
  draft_id?: string
}

// ── Chat ──────────────────────────────────────────────────────────────────────
export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  tool_calls_made?: string[]
  sources?: Array<{ title: string; url: string }>
}

export interface ChatResponse {
  reply: string
  conversation_id: number
  tool_calls_made: string[]
  sources: Array<{ title: string; url: string }>
}

// ── Search ────────────────────────────────────────────────────────────────────
export interface SearchResult {
  title: string
  url: string
  snippet: string
  published_date?: string
}

export interface SearchResponse {
  query: string
  summary: string
  results: SearchResult[]
}

// ── n8n Automation ────────────────────────────────────────────────────────────
export interface N8NWorkflow {
  id: string
  name: string
  active: boolean
  createdAt: string
  updatedAt: string
  tags?: Array<{ name: string }>
}

export interface N8NExecution {
  id: number
  workflowId: string
  status: 'success' | 'error' | 'waiting' | 'running'
  startedAt: string
  stoppedAt?: string
  mode: string
}

export interface N8NHealth {
  status: 'ok' | 'unreachable'
  code?: number
  error?: string
}

export interface TriggerWorkflowRequest {
  webhook_path: string
  payload?: Record<string, unknown>
}
