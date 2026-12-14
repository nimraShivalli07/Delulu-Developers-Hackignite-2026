import { useEffect, useRef, useState } from 'react'
import { ArrowRight, MessageSquareText, Send, Sparkles, X } from 'lucide-react'
import { askAssistant } from '../api'

const STARTER_PROMPTS = [
  "What's overdue?",
  'Show urgent refunds',
  'Which email needs a reply?',
  'Go to Dashboard',
]

export default function ChatbotWidget({
  onNavigateSection,
  onSelectKpi,
  onOpenTicket,
}) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'assistant',
      text: 'Hi! Ask me to find emails, jump to queues (Refunds, Overdue, Spam, Dashboard), or open a ticket so you can reply faster.',
      action: null,
      suggestedTickets: [],
    },
  ])
  const scrollRef = useRef(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, open])

  const executeAction = (action) => {
    if (!action) return
    if (action.type === 'navigate') {
      onNavigateSection(action.target)
    } else if (action.type === 'filter_kpi') {
      onSelectKpi(action.target)
    } else if (action.type === 'open_ticket') {
      onOpenTicket(Number(action.target))
    }
  }

  const sendQuery = async (queryText) => {
    const trimmed = queryText.trim()
    if (!trimmed || sending) return

    const userMsg = { id: Date.now(), role: 'user', text: trimmed }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setSending(true)

    try {
      const res = await askAssistant(trimmed)
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: res.reply,
          action: res.action || null,
          suggestedTickets: res.suggested_tickets || [],
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: err.message || 'Could not reach the assistant right now.',
          action: null,
          suggestedTickets: [],
        },
      ])
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed right-3 bottom-3 z-40 sm:right-5 sm:bottom-5">
      {open ? (
        <div className="flex h-[480px] max-h-[calc(100dvh-2rem)] w-[350px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-[12px] border border-[#C6B39A] bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between bg-[#3B1319] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C6B39A]" />
              <div>
                <h2 className="text-xs font-bold tracking-wide">Triage Assistant</h2>
                <p className="text-[10px] text-[#C6B39A]">Navigate emails &amp; reply faster</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-[#C6B39A] hover:bg-white/10 hover:text-white"
              aria-label="Close assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Starter Chips */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2">
            {STARTER_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuery(q)}
                className="rounded-full border border-[#EAE5DD] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6]"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F8F6F1] p-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-[9px] px-3 py-2 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#3B1319] text-white'
                      : 'border border-[#EAE5DD] bg-white text-[#280B0F]'
                  }`}
                >
                  <p>{m.text}</p>

                  {m.action && (
                    <button
                      type="button"
                      onClick={() => executeAction(m.action)}
                      className="mt-2 inline-flex items-center gap-1 rounded-[5px] bg-[#F2EDE6] px-2.5 py-1 text-[11px] font-bold text-[#3B1319] transition hover:bg-[#C6B39A]/50"
                    >
                      <span>{m.action.label}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}

                  {m.suggestedTickets?.length > 0 && (
                    <div className="mt-2 space-y-1.5 border-t border-[#EAE5DD] pt-2">
                      {m.suggestedTickets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onOpenTicket(t.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-1.5 text-left text-[11px] transition hover:bg-[#F2EDE6]"
                        >
                          <span className="min-w-0 truncate font-semibold text-[#280B0F]">
                            #{t.id} &bull; {t.urgency} &bull; {t.subject}
                          </span>
                          <span className="shrink-0 font-bold text-[#7B694E]">Open</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="text-[11px] font-medium text-[#61564D]">Thinking...</div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendQuery(input)
            }}
            className="flex items-center gap-2 border-t border-[#EAE5DD] bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about emails, refunds, or #ID..."
              className="flex-1 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center rounded-[6px] bg-[#3B1319] p-2 text-white transition hover:bg-[#52262B] disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-[#C6B39A]/50 bg-[#3B1319] px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#52262B]"
        >
          <MessageSquareText className="h-4 w-4 text-[#C6B39A]" />
          <span>Triage Assistant</span>
        </button>
      )}
    </div>
  )
}
