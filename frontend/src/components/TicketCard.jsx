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
  maskEmail,
  maskRefId,
} from '../utils'

export default function TicketCard({
  ticket,
  elapsedSeconds,
  maskPii,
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

  const totalSlaSeconds = Math.max(1, (ticket.sla_hours || 24) * 3600)
  const liveRemaining =
    ticket.status === 'Resolved'
      ? totalSlaSeconds
      : ticket.remaining_sla_seconds - elapsedSeconds
  const remainingPct =
    ticket.status === 'Resolved'
      ? 100
      : Math.max(0, Math.min(100, Math.round((liveRemaining / totalSlaSeconds) * 100)))
  const barColor =
    sla.state === 'overdue'
      ? 'bg-[#8D3A3C]'
      : sla.state === 'amber' || remainingPct < 35
        ? 'bg-[#B77A42]'
        : 'bg-[#60765B]'

  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(ticket.id))
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => onSelect(ticket)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(ticket)
        }
      }}
      className={`group cursor-pointer rounded-[9px] border border-[#EAE5DD] border-l-4 ${urgencyStyle.border} bg-white p-3.5 transition duration-200 hover:-translate-y-0.5 hover:bg-[#FAF7F2] focus:ring-2 focus:ring-[#7B694E] focus:outline-none`}
    >
      {/* Top Badges */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-bold ${urgencyStyle.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
          {ticket.urgency}
        </span>

        <span
          className={`inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-semibold ${categoryStyle}`}
        >
          {ticket.category} &bull; {confidencePct}%
        </span>

        <span
          className={`inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium ${sentimentStyle}`}
        >
          {ticket.sentiment}
        </span>
      </div>

      {/* Subject */}
      <h3 className="mt-2.5 line-clamp-2 text-sm font-bold leading-snug text-[#280B0F] group-hover:text-[#3B1319]">
        {ticket.subject}
      </h3>

      {/* Sender & Order/Account ID */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#61564D]">
        <div className="flex min-w-0 items-center gap-1.5">
          <Mail className="h-3.5 w-3.5 shrink-0 text-[#766D62]" />
          <span className="truncate font-semibold text-[#280B0F]">
            {maskPii
              ? maskEmail(ticket.sender_email, true)
              : ticket.sender_name || ticket.sender_email}
          </span>
        </div>

        {ticket.order_or_account_id && (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#EAE5DD] bg-[#F2EDE6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3B1319]">
            <Hash className="h-3 w-3 text-[#7B694E]" />
            {maskRefId(ticket.order_or_account_id, maskPii)}
          </span>
        )}
      </div>

      {/* Summary */}
      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#61564D]">
        {ticket.summary}
      </p>

      {/* Thread & Duplicate Badges */}
      {(hasMultipleOrEscalated || hasDuplicates) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {hasMultipleOrEscalated && (
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#C6B39A] bg-[#F2EDE6] px-2 py-0.5 text-[11px] font-semibold text-[#3B1319]">
              <Layers className="h-3 w-3 text-[#7B694E]" />
              {ticket.message_count >= 2 ? `${ticket.message_count} Emails` : '2+ Emails'} &bull;{' '}
              {ticket.is_escalated ? 'Escalated' : 'Thread'}
            </span>
          )}
          {hasDuplicates && (
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#8D3A3C]/25 bg-[#F6E5E3] px-2 py-0.5 text-[11px] font-semibold text-[#8D3A3C]">
              <ShieldBan className="h-3 w-3" />
              Duplicate Blocked
            </span>
          )}
        </div>
      )}

      {/* Visual SLA Deadline Progress Bar */}
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[#61564D]">
          <span>SLA Deadline</span>
          <span>{ticket.status === 'Resolved' ? 'Completed' : `${remainingPct}% left`}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE5DD]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${sla.state === 'overdue' ? 100 : remainingPct}%` }}
          />
        </div>
      </div>

      {/* Footer: Live SLA Timer + Quick Move Button */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE5DD] pt-2.5">
        <div
          className={`inline-flex items-center gap-1 rounded-[5px] px-2 py-1 font-mono text-[11px] font-bold ${
            sla.state === 'overdue'
              ? 'animate-sla-overdue bg-[#8D3A3C] text-white'
              : sla.state === 'amber'
                ? 'border border-[#B77A42]/30 bg-[#F8EBDD] text-[#965F2F]'
                : sla.state === 'resolved'
                  ? 'border border-[#60765B]/25 bg-[#EAF0E7] text-[#5D7258]'
                  : 'border border-[#EAE5DD] bg-[#FAF9F6] text-[#280B0F]'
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
            className="inline-flex items-center gap-1 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-semibold text-[#3B1319] transition hover:border-[#7B694E] hover:bg-[#EDE7DE] disabled:opacity-50"
          >
            <span>{updatingId === ticket.id ? 'Moving...' : nextLabel}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )
}
