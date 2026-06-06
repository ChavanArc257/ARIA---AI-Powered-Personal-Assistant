import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import {
  Activity, AlertCircle, CheckCircle2, ChevronRight,
  Clock, ExternalLink, Loader2, Play, Power, PowerOff,
  RefreshCw, Tag, Workflow, Zap,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { n8nApi } from '@/services'
import type { N8NExecution, N8NWorkflow } from '@/types'
import clsx from 'clsx'

// ── Pre-built workflow cards shown even before connecting n8n ─────────────────
const PRESET_WORKFLOWS = [
  {
    name: 'Daily Task Digest',
    description: 'Runs every morning at 8am. Fetches your task summary and drafts a digest email.',
    icon: '📋',
    file: 'daily_task_digest.json',
    tags: ['scheduled', 'email', 'tasks'],
  },
  {
    name: 'Webhook → Task',
    description: 'Expose an n8n webhook URL. Any external system can POST to it to create a PAI task.',
    icon: '🪝',
    file: 'webhook_to_task.json',
    tags: ['webhook', 'tasks', 'integration'],
  },
  {
    name: 'RSS Feed → Notes',
    description: 'Every 6 hours, fetches top articles from an RSS feed and saves them as searchable notes.',
    icon: '📰',
    file: 'rss_to_notes.json',
    tags: ['scheduled', 'notes', 'rss'],
  },
]

function StatusBadge({ status }: { status: N8NExecution['status'] }) {
  const map = {
    success: { cls: 'badge-green', icon: <CheckCircle2 className="w-3 h-3" />, label: 'Success' },
    error:   { cls: 'badge-red',   icon: <AlertCircle className="w-3 h-3" />,  label: 'Error' },
    waiting: { cls: 'badge-amber', icon: <Clock className="w-3 h-3" />,        label: 'Waiting' },
    running: { cls: 'badge-blue',  icon: <Loader2 className="w-3 h-3 animate-spin" />, label: 'Running' },
  }
  const { cls, icon, label } = map[status] ?? map.waiting
  return (
    <span className={clsx(cls, 'badge gap-1')}>
      {icon}{label}
    </span>
  )
}

function WorkflowRow({
  wf,
  onToggle,
  onViewExecutions,
}: {
  wf: N8NWorkflow
  onToggle: (wf: N8NWorkflow) => void
  onViewExecutions: (wf: N8NWorkflow) => void
}) {
  return (
    <div className="card p-4 flex items-center gap-4 hover:border-brand-300 dark:hover:border-brand-700 transition-colors">
      <div className={clsx(
        'w-2.5 h-2.5 rounded-full shrink-0',
        wf.active ? 'bg-green-500 animate-pulse' : 'bg-gray-300 dark:bg-gray-600'
      )} />

      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm text-gray-900 dark:text-white truncate">{wf.name}</p>
        <div className="flex items-center gap-2 mt-1">
          <span className={clsx('text-xs', wf.active ? 'text-green-600' : 'text-gray-400')}>
            {wf.active ? 'Active' : 'Inactive'}
          </span>
          {wf.tags?.map((t) => (
            <span key={t.name} className="badge-gray text-xs">{t.name}</span>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => onViewExecutions(wf)}
          className="btn-ghost text-xs py-1.5 px-2.5"
          title="View executions"
        >
          <Activity className="w-3.5 h-3.5" />
          History
        </button>
        <button
          onClick={() => onToggle(wf)}
          className={clsx('btn text-xs py-1.5 px-2.5', wf.active ? 'btn-secondary' : 'btn-primary')}
          title={wf.active ? 'Deactivate' : 'Activate'}
        >
          {wf.active
            ? <><PowerOff className="w-3.5 h-3.5" /> Deactivate</>
            : <><Power className="w-3.5 h-3.5" /> Activate</>}
        </button>
      </div>
    </div>
  )
}

function ExecutionRow({ ex }: { ex: N8NExecution }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 text-sm">
      <StatusBadge status={ex.status} />
      <span className="text-gray-500 text-xs tabular-nums">#{ex.id}</span>
      <span className="text-gray-500 text-xs ml-auto">
        {ex.startedAt ? format(new Date(ex.startedAt), 'MMM d, HH:mm:ss') : '—'}
      </span>
    </div>
  )
}

export default function AutomationsPage() {
  const qc = useQueryClient()
  const [selectedWf, setSelectedWf] = useState<N8NWorkflow | null>(null)
  const [tab, setTab] = useState<'workflows' | 'presets' | 'executions'>('workflows')

  // n8n health
  const { data: health } = useQuery({
    queryKey: ['n8n-health'],
    queryFn: n8nApi.health,
    retry: false,
    refetchInterval: 30_000,
  })

  const n8nOnline = health?.status === 'ok'

  // Workflows list
  const { data: workflows = [], isLoading: wfLoading, refetch: refetchWf } = useQuery({
    queryKey: ['n8n-workflows'],
    queryFn: n8nApi.listWorkflows,
    enabled: n8nOnline,
    retry: false,
  })

  // Executions (for selected workflow or all)
  const { data: executions = [], isLoading: exLoading } = useQuery({
    queryKey: ['n8n-executions', selectedWf?.id],
    queryFn: () => n8nApi.listExecutions(selectedWf?.id, 30),
    enabled: tab === 'executions',
    refetchInterval: 10_000,
  })

  // Toggle active state
  const toggleMutation = useMutation({
    mutationFn: (wf: N8NWorkflow) =>
      wf.active ? n8nApi.deactivateWorkflow(wf.id) : n8nApi.activateWorkflow(wf.id),
    onSuccess: (_, wf) => {
      qc.invalidateQueries({ queryKey: ['n8n-workflows'] })
      toast.success(`Workflow ${wf.active ? 'deactivated' : 'activated'}`)
    },
    onError: () => toast.error('Failed to update workflow'),
  })

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Workflow className="w-6 h-6 text-brand-600" /> Automations
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Powered by n8n workflow automation</p>
        </div>

        <div className="flex items-center gap-3">
          {/* n8n health indicator */}
          <div className={clsx(
            'flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border',
            n8nOnline
              ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300'
              : 'bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500'
          )}>
            <span className={clsx('w-2 h-2 rounded-full', n8nOnline ? 'bg-green-500' : 'bg-gray-400')} />
            {n8nOnline ? 'n8n connected' : 'n8n offline'}
          </div>

          <a
            href="http://localhost:5678"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary text-sm"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open n8n
          </a>

          <button onClick={() => { refetchWf() }} className="btn-ghost p-2" title="Refresh">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* n8n offline notice */}
      {!n8nOnline && (
        <div className="card p-4 mb-5 border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">n8n is not reachable</p>
            <p className="text-sm text-amber-700 dark:text-amber-300 mt-0.5">
              Make sure n8n is running: <code className="font-mono text-xs">docker compose up n8n -d</code>
              {' '}then visit <a href="http://localhost:5678" className="underline" target="_blank" rel="noopener noreferrer">localhost:5678</a> to set it up.
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 dark:border-gray-800 mb-5">
        {([
          { id: 'workflows', label: 'My Workflows', icon: Workflow },
          { id: 'presets',   label: 'Pre-built',    icon: Zap       },
          { id: 'executions',label: 'Executions',   icon: Activity  },
        ] as const).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={clsx(
              'flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
              tab === id
                ? 'border-brand-500 text-brand-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
            )}
          >
            <Icon className="w-4 h-4" />{label}
          </button>
        ))}
      </div>

      {/* ── Workflows tab ─────────────────────────────────────────────────── */}
      {tab === 'workflows' && (
        <div>
          {!n8nOnline ? (
            <div className="text-center py-16 text-gray-400">
              <Workflow className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Connect n8n to manage workflows</p>
            </div>
          ) : wfLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
          ) : workflows.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Workflow className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="mb-3">No workflows yet</p>
              <button onClick={() => setTab('presets')} className="btn-primary">
                <Zap className="w-4 h-4" /> Browse pre-built workflows
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {workflows.map((wf) => (
                <WorkflowRow
                  key={wf.id}
                  wf={wf}
                  onToggle={(w) => toggleMutation.mutate(w)}
                  onViewExecutions={(w) => { setSelectedWf(w); setTab('executions') }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Pre-built tab ─────────────────────────────────────────────────── */}
      {tab === 'presets' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Import these workflow JSON files into n8n via{' '}
            <strong>Settings → Import workflow</strong>.
            Files are in <code className="font-mono text-xs">n8n/workflows/</code> in the project root.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRESET_WORKFLOWS.map((pw) => (
              <div key={pw.name} className="card p-5 flex flex-col gap-3 hover:border-brand-300 dark:hover:border-brand-700 transition-colors">
                <span className="text-3xl">{pw.icon}</span>
                <div>
                  <h3 className="font-semibold text-sm text-gray-900 dark:text-white">{pw.name}</h3>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">{pw.description}</p>
                </div>
                <div className="flex flex-wrap gap-1 mt-auto">
                  {pw.tags.map((t) => (
                    <span key={t} className="badge-blue text-xs flex items-center gap-1">
                      <Tag className="w-2.5 h-2.5" />{t}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <code className="text-xs text-gray-400 font-mono flex-1 truncate">{pw.file}</code>
                  <a
                    href="http://localhost:5678"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary text-xs py-1 px-2.5"
                  >
                    Import <ChevronRight className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Quick-start instructions */}
          <div className="card p-5 mt-4">
            <h3 className="font-semibold text-sm text-gray-900 dark:text-white mb-3 flex items-center gap-2">
              <Play className="w-4 h-4 text-brand-500" /> Quick-start guide
            </h3>
            <ol className="text-sm text-gray-600 dark:text-gray-400 space-y-2 list-decimal list-inside">
              <li>Open <a href="http://localhost:5678" target="_blank" rel="noopener noreferrer" className="text-brand-600 underline">n8n at localhost:5678</a></li>
              <li>Sign in with the credentials from your <code className="font-mono text-xs">.env</code> (<code>N8N_USER</code> / <code>N8N_PASSWORD</code>)</li>
              <li>Go to <strong>Settings → n8n API</strong> and generate an API key → add it to <code className="font-mono text-xs">N8N_API_KEY</code> in <code>.env</code></li>
              <li>Click <strong>+ Add workflow → Import from file</strong> and pick any JSON from <code>n8n/workflows/</code></li>
              <li>Configure credentials in the workflow nodes (PAI JWT, Gmail, etc.) then click <strong>Activate</strong></li>
            </ol>
          </div>
        </div>
      )}

      {/* ── Executions tab ────────────────────────────────────────────────── */}
      {tab === 'executions' && (
        <div>
          {selectedWf && (
            <div className="flex items-center gap-2 mb-4 text-sm text-gray-500">
              <button onClick={() => setSelectedWf(null)} className="hover:text-brand-600">All workflows</button>
              <ChevronRight className="w-4 h-4" />
              <span className="text-gray-900 dark:text-white font-medium">{selectedWf.name}</span>
              <button
                onClick={() => setSelectedWf(null)}
                className="ml-auto btn-ghost text-xs"
              >
                Clear filter
              </button>
            </div>
          )}

          {!n8nOnline ? (
            <div className="text-center py-12 text-gray-400">
              <Activity className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p>n8n not connected</p>
            </div>
          ) : exLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
          ) : executions.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Activity className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p>No executions yet</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 text-xs font-medium text-gray-500 uppercase tracking-wider flex gap-3">
                <span>Status</span><span>ID</span><span className="ml-auto">Started at</span>
              </div>
              {executions.map((ex) => <ExecutionRow key={ex.id} ex={ex} />)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
