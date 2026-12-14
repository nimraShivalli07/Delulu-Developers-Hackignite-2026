import { useEffect, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Hash,
  Mail,
  MessageSquare,
  Save,
  ShieldAlert,
  ShieldBan,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  X,
} from 'lucide-react'
import {
  CATEGORY_STYLES,
  SENTIMENT_STYLES,
  URGENCY_STYLES,
  formatSlaCountdown,
  formatTimestamp,
  maskEmail,
  maskPiiText,
  maskRefId,
} from '../utils'

export default function TicketDetailDrawer({
  ticket,
  elapsedSeconds,
  maskPii,
  onClose,
  onPatchTicket,
  onSendReply,
  onMoveToBin,
}) {
  const [draftReply, setDraftReply] = useState('')
  const [savingDraft, setSavingDraft] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [updatingUrgency, setUpdatingUrgency] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (ticket) {
      setDraftReply(ticket.draft_reply || '')
    }
  }, [ticket?.id, ticket?.draft_reply])

  if (!ticket) return null

  const sla = formatSlaCountdown(ticket.remaining_sla_seconds, elapsedSeconds, ticket.status)
  const urgencyStyle = URGENCY_STYLES[ticket.urgency] || URGENCY_STYLES.Low
  const categoryStyle = CATEGORY_STYLES[ticket.category] || CATEGORY_STYLES['General Inquiry']
  const sentimentStyle = SENTIMENT_STYLES[ticket.sentiment] || SENTIMENT_STYLES.Neutral
  const confidencePct = Math.round((ticket.confidence ?? 0) * 100)

  const handleUrgencyChange = async (e) => {
    const newUrgency = e.target.value
    if (newUrgency === ticket.urgency) return
    setUpdatingUrgency(true)
    try {
      await onPatchTicket(ticket.id, { urgency: newUrgency }, 'Urgency updated')
    } finally {
      setUpdatingUrgency(false)
    }
  }

  const handleSaveDraft = async () => {
    setSavingDraft(true)
    try {
      await onPatchTicket(ticket.id, { draft_reply: draftReply }, 'Reply draft saved')
    } finally {
      setSavingDraft(false)
    }
  }

  const handleApproveAndResolve = async () => {
    setResolving(true)
    try {
      if (onSendReply && draftReply.trim()) {
        await onSendReply(ticket.id, { body: draftReply.trim(), resolve_ticket: true })
      } else {
        await onPatchTicket(
          ticket.id,
          { draft_reply: draftReply, status: 'Resolved' },
          'Ticket approved & resolved'
        )
      }
    } finally {
      setResolving(false)
    }
  }

  let nonDupCounter = 0

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-400">
                TICKET #{ticket.id}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {ticket.status}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${urgencyStyle.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
                {ticket.urgency}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                  sla.state === 'overdue'
                    ? 'animate-sla-overdue bg-red-600 text-white'
                    : sla.state === 'amber'
                      ? 'border border-amber-300 bg-amber-50 text-amber-800'
                      : sla.state === 'resolved'
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {sla.state === 'overdue' ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {sla.label}
              </span>
            </div>

            <h2 className="mt-2 text-base font-bold leading-snug text-slate-900 sm:text-lg">
              {ticket.subject}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close ticket drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:space-y-6 sm:px-6 sm:py-5">
          {/* Extracted Intelligence Box */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Extracted Intelligence
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${categoryStyle}`}
                >
                  {ticket.category} &bull; {confidencePct}%
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${sentimentStyle}`}
                >
                  {ticket.sentiment}
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <User className="h-3 w-3" />
                  Sender
                </span>
                <p className="mt-1 font-semibold text-[#280B0F]">
                  {maskPii
                    ? maskEmail(ticket.sender_email, true)
                    : ticket.sender_name || 'Unknown Name'}
                </p>
                <p className="text-[#61564D]">{maskEmail(ticket.sender_email, maskPii)}</p>
              </div>

              <div className="rounded-lg border border-[#EAE5DD] bg-white p-2.5">
                <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#766D62]">
                  <Hash className="h-3 w-3" />
                  Account / Order ID
                </span>
                <p className="mt-1 font-mono text-sm font-bold text-[#280B0F]">
                  {ticket.order_or_account_id
                    ? maskRefId(ticket.order_or_account_id, maskPii)
                    : 'None detected'}
                </p>
                <p className="text-[11px] text-slate-400">
                  SLA Rule: {ticket.sla_hours}h threshold
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-2.5 sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Requested Action
                </span>
                <p className="mt-1 font-medium text-slate-800">{ticket.requested_action}</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  AI Reasoning Tag
                </span>
                <p className="mt-1 text-slate-700">{ticket.reasoning}</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <label
                  htmlFor="manual-urgency-override"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400"
                >
                  Manual Urgency Override
                </label>
                <select
                  id="manual-urgency-override"
                  value={ticket.urgency}
                  disabled={updatingUrgency}
                  onChange={handleUrgencyChange}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
                >
                  <option value="Critical">Critical (4h SLA)</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>
          </section>

          {/* Chronological Email Thread History */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-slate-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Chronological Thread History ({ticket.messages?.length || 0})
                </h3>
              </div>
              {ticket.is_escalated && (
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                  <TrendingUp className="h-3 w-3" />
                  Thread Escalated
                </span>
              )}
            </div>

            <div className="space-y-3">
              {(ticket.messages || []).map((msg) => {
                const isDup = msg.is_duplicate
                if (!isDup) nonDupCounter += 1
                const isFollowUp = !isDup && nonDupCounter > 1

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3.5 text-xs ${
                      isDup
                        ? 'border-violet-200 bg-violet-50/40'
                        : isFollowUp
                          ? 'border-indigo-200 bg-indigo-50/30'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        <span>{maskEmail(msg.sender_email, maskPii)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {isDup ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                            <ShieldBan className="h-3 w-3" />
                            Blocked Duplicate
                          </span>
                        ) : isFollowUp ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                            <TrendingUp className="h-3 w-3" />
                            Follow-up Escalation
                          </span>
                        ) : (
                          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Initial Inbound
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatTimestamp(msg.received_at)}
                        </span>
                      </div>
                    </div>

                    <p className="mt-1.5 font-semibold text-slate-700">
                      {maskPiiText(msg.subject, maskPii)}
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-600">
                      {maskPiiText(msg.body, maskPii)}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Grounded AI Reply Draft */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="grounded-draft-textarea"
                className="text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                Grounded AI Reply Draft
              </label>
              <span className="text-[11px] text-slate-400">
                Editable &bull; No unverified order/refund promises
              </span>
            </div>

            <textarea
              id="grounded-draft-textarea"
              rows={7}
              value={draftReply}
              onChange={(e) => setDraftReply(e.target.value)}
              placeholder={
                ticket.category === 'Spam'
                  ? 'Flagged as Spam — no customer reply recommended.'
                  : 'Write or refine customer reply...'
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
              {onMoveToBin ? (
                <button
                  type="button"
                  onClick={() => onMoveToBin(ticket.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C] transition hover:opacity-85"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Move to Bin
                </button>
              ) : (
                <span />
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                disabled={!draftReply}
                onClick={async () => {
                  if (!draftReply) return
                  try {
                    await navigator.clipboard.writeText(draftReply)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                  } catch {
                    // ignore clipboard permission errors
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE5DD] bg-[#FAF9F6] px-3.5 py-2 text-xs font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6] disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#60765B]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy Reply'}
              </button>

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={savingDraft || resolving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingDraft ? 'Saving...' : 'Save Draft'}
              </button>

                <button
                  type="button"
                  onClick={handleApproveAndResolve}
                  disabled={resolving || savingDraft}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {resolving ? 'Sending...' : 'Send Reply & Resolve'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  )
}
