import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Copy, Loader2, Mail, PenSquare, Sparkles, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { emailApi } from '@/services'
import type { EmailDraftOut, EmailSummary } from '@/types'
import clsx from 'clsx'

const PRIORITY_CLASS: Record<string, string> = {
  high:   'badge-red',
  medium: 'badge-amber',
  low:    'badge-gray',
}

async function connectGoogle() {
  const res = await fetch('/api/auth/google')
  const data = await res.json()
  window.location.href = data.auth_url
}

function EmailRow({ email, selected, onClick }: { email: EmailSummary; selected: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      className={clsx(
        'flex items-start gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800 cursor-pointer transition-colors',
        selected ? 'bg-brand-50 dark:bg-brand-900/20' : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{email.from_email.split('<')[0].trim()}</p>
          <span className={PRIORITY_CLASS[email.priority] + ' badge shrink-0'}>{email.priority}</span>
        </div>
        <p className="text-sm text-gray-700 dark:text-gray-300 truncate mt-0.5">{email.subject}</p>
        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{email.summary}</p>
      </div>
    </div>
  )
}

function DraftComposer({ onClose }: { onClose: () => void }) {
  const [to, setTo] = useState('')
  const [instruction, setInstruction] = useState('')
  const [tone, setTone] = useState('professional')
  const [draft, setDraft] = useState<EmailDraftOut | null>(null)

  const draftMutation = useMutation({
    mutationFn: emailApi.draft,
    onSuccess: (d) => { setDraft(d); toast.success('Draft generated!') },
    onError: () => toast.error('Failed to generate draft'),
  })

  function generate(e: React.FormEvent) {
    e.preventDefault()
    draftMutation.mutate({
      to: to.split(',').map((a) => a.trim()).filter(Boolean),
      instruction,
      tone,
    })
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-xl animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-500" /> AI Email Drafter
          </h2>
          <button onClick={onClose} className="btn-ghost p-1"><X className="w-4 h-4" /></button>
        </div>

        {!draft ? (
          <form onSubmit={generate} className="space-y-4">
            <div>
              <label className="label">To (comma-separated emails)</label>
              <input className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="recipient@example.com" required />
            </div>
            <div>
              <label className="label">What should the email say?</label>
              <textarea
                className="input resize-none"
                rows={4}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="e.g. Follow up on the Q4 budget discussion from Monday's meeting."
                required
              />
            </div>
            <div>
              <label className="label">Tone</label>
              <select className="input" value={tone} onChange={(e) => setTone(e.target.value)}>
                <option value="professional">Professional</option>
                <option value="friendly">Friendly</option>
                <option value="formal">Formal</option>
                <option value="casual">Casual</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={draftMutation.isPending} className="btn-primary">
                {draftMutation.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</> : <><Sparkles className="w-4 h-4" /> Generate draft</>}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="label">To</p>
              <p className="text-sm text-gray-700 dark:text-gray-300">{draft.to.join(', ')}</p>
            </div>
            <div>
              <p className="label">Subject</p>
              <p className="text-sm font-medium text-gray-900 dark:text-white">{draft.subject}</p>
            </div>
            <div>
              <p className="label">Body</p>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap leading-relaxed">
                {draft.body}
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { navigator.clipboard.writeText(draft.body); toast.success('Copied to clipboard') }}
                className="btn-secondary"
              >
                <Copy className="w-4 h-4" /> Copy
              </button>
              <button onClick={() => setDraft(null)} className="btn-secondary">Edit prompt</button>
              <button onClick={onClose} className="btn-primary">Done</button>
            </div>
            {draft.draft_id && (
              <p className="text-xs text-gray-400 text-center">Saved as Gmail draft · ID: {draft.draft_id}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function EmailPage() {
  const [selected, setSelected] = useState<EmailSummary | null>(null)
  const [showComposer, setShowComposer] = useState(false)

  const { data: emails = [], isLoading, error } = useQuery({
    queryKey: ['inbox'],
    queryFn: () => emailApi.inbox(),
    retry: false,
  })

  const notConnected = (error as any)?.response?.status === 403

  return (
    <div className="flex h-screen">
      {/* Email list */}
      <div className="flex flex-col w-full max-w-sm border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100 dark:border-gray-800">
          <h1 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Mail className="w-4 h-4" /> Inbox
          </h1>
          <button onClick={() => setShowComposer(true)} className="btn-primary text-xs py-1.5 px-2.5" disabled={notConnected}>
            <PenSquare className="w-3.5 h-3.5" /> Draft
          </button>
        </div>

        {notConnected ? (
          <div className="p-5 text-center">
            <p className="text-sm text-gray-500 mb-3">Google account not connected</p>
            <button onClick={connectGoogle} className="btn-primary text-sm">
              Connect Google
            </button>
          </div>
        ) : isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-gray-400" /></div>
        ) : emails.length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm">No emails in inbox</div>
        ) : (
          <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
            {emails.map((email) => (
              <EmailRow key={email.id} email={email} selected={selected?.id === email.id} onClick={() => setSelected(email)} />
            ))}
          </div>
        )}
      </div>

      {/* Detail pane */}
      <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        {selected ? (
          <div className="max-w-2xl w-full p-8">
            <div className="card p-6">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">{selected.subject}</h2>
              <p className="text-sm text-gray-500 mb-4">From: {selected.from_email}</p>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                <p className="font-medium text-brand-600 dark:text-brand-400 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> AI Summary
                </p>
                <p>{selected.summary}</p>
                {selected.snippet !== selected.summary && (
                  <>
                    <p className="font-medium text-gray-500 mt-4 mb-1 text-xs uppercase tracking-wider">Snippet</p>
                    <p className="text-gray-500 text-xs">{selected.snippet}</p>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 mt-4">
                <span className={PRIORITY_CLASS[selected.priority] + ' badge'}>{selected.priority} priority</span>
                <span className="badge-gray">{selected.category}</span>
                <span className="text-xs text-gray-400 ml-auto">{selected.date}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center text-gray-400">
            <Mail className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>Select an email to view</p>
          </div>
        )}
      </div>

      {showComposer && <DraftComposer onClose={() => setShowComposer(false)} />}
    </div>
  )
}