import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format, isToday, isPast, parseISO } from 'date-fns'
import {
  AlertCircle, Calendar, Check, ChevronDown, Circle,
  Loader2, Plus, Trash2, X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { tasksApi } from '@/services'
import type { Task, TaskCreate, TaskPriority, TaskStatus } from '@/types'
import clsx from 'clsx'

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low:    'badge-gray',
  medium: 'badge-blue',
  high:   'badge-amber',
  urgent: 'badge-red',
}

const STATUS_OPTIONS: TaskStatus[] = ['todo', 'in_progress', 'done', 'cancelled']

function PriorityBadge({ p }: { p: TaskPriority }) {
  return <span className={PRIORITY_COLORS[p] + ' badge'}>{p}</span>
}

function TaskRow({ task, onToggle, onDelete }: {
  task: Task
  onToggle: (t: Task) => void
  onDelete: (id: number) => void
}) {
  const isDone = task.status === 'done'
  const isOverdue = task.due_date && isPast(parseISO(task.due_date)) && !isDone
  return (
    <div className={clsx(
      'flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors',
      isDone
        ? 'bg-gray-50 dark:bg-gray-900 border-gray-100 dark:border-gray-800 opacity-60'
        : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-brand-300 dark:hover:border-brand-700'
    )}>
      <button
        onClick={() => onToggle(task)}
        className={clsx(
          'shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors',
          isDone
            ? 'bg-green-500 border-green-500'
            : 'border-gray-300 dark:border-gray-600 hover:border-brand-500'
        )}
      >
        {isDone && <Check className="w-3 h-3 text-white" />}
      </button>

      <div className="flex-1 min-w-0">
        <p className={clsx('text-sm font-medium truncate', isDone && 'line-through text-gray-400')}>{task.title}</p>
        {task.due_date && (
          <p className={clsx('text-xs mt-0.5', isOverdue ? 'text-red-500' : 'text-gray-400 dark:text-gray-500')}>
            {isOverdue && <AlertCircle className="w-3 h-3 inline mr-1" />}
            {format(parseISO(task.due_date), 'MMM d, h:mm a')}
          </p>
        )}
      </div>

      <PriorityBadge p={task.priority} />

      <button
        onClick={() => onDelete(task.id)}
        className="shrink-0 p-1 text-gray-300 dark:text-gray-600 hover:text-red-500 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

function CreateTaskModal({ onClose, onCreate }: {
  onClose: () => void
  onCreate: (d: TaskCreate) => void
}) {
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [dueDate, setDueDate] = useState('')
  const [description, setDescription] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onCreate({ title, priority, due_date: dueDate || undefined, description: description || undefined })
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900 dark:text-white">New task</h2>
          <button onClick={onClose} className="btn-ghost p-1"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Title</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="What needs to be done?" required />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input resize-none" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional details…" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Priority</label>
              <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="label">Due date</label>
              <input className="input" type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create task</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function TasksPage() {
  const qc = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [filter, setFilter] = useState<TaskStatus | 'all'>('all')

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', filter],
    queryFn: () => tasksApi.list(filter !== 'all' ? { status: filter } : undefined),
  })

  const { data: summary } = useQuery({
    queryKey: ['tasks-summary'],
    queryFn: tasksApi.summary,
  })

  const createMutation = useMutation({
    mutationFn: tasksApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['tasks-summary'] }); toast.success('Task created') },
    onError: () => toast.error('Failed to create task'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => tasksApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['tasks-summary'] }) },
  })

  const deleteMutation = useMutation({
    mutationFn: tasksApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['tasks-summary'] }); toast.success('Task deleted') },
    onError: () => toast.error('Failed to delete task'),
  })

  function toggleTask(task: Task) {
    const nextStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done'
    updateMutation.mutate({ id: task.id, data: { status: nextStatus } })
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Total',      value: summary.total_tasks, color: 'text-gray-900 dark:text-white' },
            { label: 'Done',       value: summary.completed,   color: 'text-green-600' },
            { label: 'In progress',value: summary.in_progress, color: 'text-blue-600' },
            { label: 'Overdue',    value: summary.overdue,     color: 'text-red-600' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card p-4 text-center">
              <p className={clsx('text-2xl font-bold', color)}>{value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <div className="page-header">
        <h1 className="page-title">Tasks</h1>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> New task
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 mb-4 border-b border-gray-200 dark:border-gray-800">
        {(['all', ...STATUS_OPTIONS] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={clsx(
              'px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors capitalize',
              filter === s
                ? 'border-brand-500 text-brand-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
            )}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Task list */}
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Circle className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No tasks here. Create one above!</p>
        </div>
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={toggleTask} onDelete={(id) => deleteMutation.mutate(id)} />
          ))}
        </div>
      )}

      {showCreate && (
        <CreateTaskModal
          onClose={() => setShowCreate(false)}
          onCreate={(d) => createMutation.mutate(d)}
        />
      )}
    </div>
  )
}
