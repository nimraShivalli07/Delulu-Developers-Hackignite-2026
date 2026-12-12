import {
  ArrowRight,
  Clock,
  Hash,
  Layers,
  Mail,
  ShieldAlert,
  ShieldBan,
} from 'lucide-react'
import {
  CATEGORY_STYLES,
  NEXT_STATUS,
  NEXT_STATUS_LABEL,
  SENTIMENT_STYLES,
  URGENCY_STYLES,
  formatSlaCountdown,
} from '../utils'

export default function TicketCard({
  ticket,
  elapsedSeconds,
  onSelect,
  onAdvanceStatus,
  updatingId,
}) {
  const urgencyStyle = URGENCY_STYLES[ticket.urgency] || URGENCY_STYLES.Low
  const sentimentStyle = SENTIMENT_STYLES[ticket.sentiment] || SENTIMENT_STYLES.Neutral
  const categoryStyle = CATEGORY_STYLES[ticket.category] || CATEGORY_STYLES['General Inquiry']
  const sla = formatSlaCountdown(ticket.remaining_sla_seconds, elapsedSeconds, ticket.status)

  const confidencePct = Math.round((ticket.confidence ?? 0) * 100)
  const hasMultipleOrEscalated = ticket.is_escalated || ticket.message_count > 1
  const hasDuplicates =
    ticket.duplicate_count > 0 || (ticket.messages || []).some((m) => m.is_duplicate)
  const nextStatus = NEXT_STATUS[ticket.status]
  const nextLabel = NEXT_STATUS_LABEL[ticket.status]

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(ticket)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(ticket)
        }
      }}
      className={`group cursor-pointer rounded-xl border border-slate-200 border-l-4 ${urgencyStyle.border} bg-white p-3.5 shadow-xs transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus:ring-2 focus:ring-indigo-500 focus:outline-none`}
    >
      {/* Top Badges Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${urgencyStyle.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
          {ticket.urgency}
        </span>

        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${categoryStyle}`}
        >
          {ticket.category} &bull; {confidencePct}%
        </span>

        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${sentimentStyle}`}
        >
          {ticket.sentiment}
        </span>
      </div>

      {/* Subject */}
      <h3 className="mt-2.5 line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-indigo-700">
        {ticket.subject}
      </h3>

      {/* Sender & Order/Account ID */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex min-w-0 items-center gap-1.5">
          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate font-medium text-slate-700">
            {ticket.sender_name || ticket.sender_email}
          </span>
          {ticket.sender_name && (
            <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
              ({ticket.sender_email})
            </span>
          )}
        </div>

        {ticket.order_or_account_id && (
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
            <Hash className="h-3 w-3 text-slate-400" />
            {ticket.order_or_account_id}
          </span>
        )}
      </div>

      {/* Summary */}
      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
        {ticket.summary}
      </p>

      {/* Thread & Duplicate Badges */}
      {(hasMultipleOrEscalated || hasDuplicates) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {hasMultipleOrEscalated && (
            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
              <Layers className="h-3 w-3" />
              {ticket.message_count >= 2 ? `${ticket.message_count} Emails` : '2+ Emails'} &bull;{' '}
              {ticket.is_escalated ? 'Escalated' : 'Thread'}
            </span>
          )}
          {hasDuplicates && (
            <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
              <ShieldBan className="h-3 w-3" />
              Duplicate Blocked
            </span>
          )}
        </div>
      )}

      {/* Footer: Live SLA Timer + Quick Move Button */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <div
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-bold ${
            sla.state === 'overdue'
              ? 'animate-sla-overdue border border-red-300 bg-red-600 text-white'
              : sla.state === 'amber'
                ? 'border border-amber-300 bg-amber-50 text-amber-800'
                : sla.state === 'resolved'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border border-slate-200 bg-slate-50 text-slate-700'
          }`}
        >
          {sla.state === 'overdue' ? (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Clock className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{sla.label}</span>
        </div>

        {nextStatus && (
          <button
            type="button"
            disabled={updatingId === ticket.id}
            onClick={(e) => {
              e.stopPropagation()
              onAdvanceStatus(ticket.id, nextStatus)
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
          >
            <span>{updatingId === ticket.id ? 'Moving...' : nextLabel}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )
}
