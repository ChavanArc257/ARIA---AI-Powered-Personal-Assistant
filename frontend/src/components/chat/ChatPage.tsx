import { useEffect, useRef, useState } from 'react'
import { Bot, ExternalLink, Loader2, Send, User, Wrench } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import toast from 'react-hot-toast'
import { chatApi } from '@/services'
import type { ChatMessage } from '@/types'
import clsx from 'clsx'

const SUGGESTIONS = [
  "What's on my calendar this week?",
  "Create a task: review Q4 report, due Friday",
  "Summarize my inbox",
  "Search for latest AI news",
  "Create a note about today's meeting",
]

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState<number | undefined>()
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function sendMessage(text: string) {
    if (!text.trim() || loading) return
    const userMsg: ChatMessage = { role: 'user', content: text }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      const res = await chatApi.send(text, conversationId)
      setConversationId(res.conversation_id)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          tool_calls_made: res.tool_calls_made,
          sources: res.sources,
        },
      ])
    } catch (err: any) {
      toast.error('Failed to get response')
      setMessages((prev) => prev.slice(0, -1))
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <Bot className="w-5 h-5 text-brand-600" />
        <div>
          <h1 className="font-semibold text-gray-900 dark:text-white text-sm">AI Assistant</h1>
          <p className="text-xs text-gray-500">Powered by Ollama · {conversationId ? `Conversation #${conversationId}` : 'New conversation'}</p>
        </div>
        {conversationId && (
          <button
            onClick={() => { setMessages([]); setConversationId(undefined) }}
            className="ml-auto btn-ghost text-xs"
          >
            New chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        {messages.length === 0 && (
          <div className="max-w-2xl mx-auto text-center py-16 animate-fade-in">
            <Bot className="w-12 h-12 text-brand-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">How can I help you?</h2>
            <p className="text-sm text-gray-500 mb-8">I can manage your calendar, draft emails, search the web, and more.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-300 hover:bg-brand-50 dark:hover:bg-brand-900/20 hover:border-brand-300 dark:hover:border-brand-700 transition-colors text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={clsx('flex gap-3 max-w-3xl', msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto')}>
            {/* Avatar */}
            <div className={clsx(
              'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center',
              msg.role === 'user' ? 'bg-brand-600' : 'bg-gray-200 dark:bg-gray-700'
            )}>
              {msg.role === 'user'
                ? <User className="w-4 h-4 text-white" />
                : <Bot className="w-4 h-4 text-gray-600 dark:text-gray-300" />}
            </div>

            <div className={clsx('flex flex-col gap-1', msg.role === 'user' ? 'items-end' : 'items-start')}>
              {/* Tool calls badge */}
              {msg.tool_calls_made && msg.tool_calls_made.length > 0 && (
                <div className="flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500">
                  <Wrench className="w-3 h-3" />
                  <span>{msg.tool_calls_made.join(', ')}</span>
                </div>
              )}

              {/* Bubble */}
              <div className={clsx(
                'rounded-2xl px-4 py-3 text-sm max-w-xl',
                msg.role === 'user'
                  ? 'bg-brand-600 text-white rounded-tr-sm'
                  : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 rounded-tl-sm'
              )}>
                {msg.role === 'assistant' ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-li:my-0"
                  >
                    {msg.content}
                  </ReactMarkdown>
                ) : (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                )}
              </div>

              {/* Sources */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {msg.sources.map((s, si) => (
                    <a
                      key={si}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {s.title.slice(0, 40)}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-3 max-w-3xl mr-auto">
            <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
              <Bot className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </div>
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl rounded-tl-sm px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-4 py-4">
        <div className="max-w-3xl mx-auto flex items-end gap-2">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything… (Enter to send, Shift+Enter for new line)"
            className="input flex-1 resize-none min-h-[42px] max-h-32 py-2.5"
            style={{ height: 'auto' }}
            onInput={(e) => {
              const el = e.currentTarget
              el.style.height = 'auto'
              el.style.height = Math.min(el.scrollHeight, 128) + 'px'
            }}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || loading}
            className="btn-primary h-[42px] px-3"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
