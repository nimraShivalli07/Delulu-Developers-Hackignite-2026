import { ArrowRight, Clock, ShieldAlert } from 'lucide-react'
import {
  NEXT_STATUS,
  NEXT_STATUS_LABEL,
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
  const sla = formatSlaCountdown(ticket.remaining_sla_seconds, elapsedSeconds, ticket.status)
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

  const senderDisplay = maskPii
    ? maskEmail(ticket.sender_email, true)
    : ticket.sender_name || ticket.sender_email.split('@')[0]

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
      className={`glass-kanban-card group cursor-pointer rounded-[9px] border border-[#EAE5DD]/80 border-l-4 ${urgencyStyle.border} p-4 shadow-xs transition duration-200 hover:-translate-y-0.5 focus:ring-2 focus:ring-[#7B694E] focus:outline-none`}
    >
      {/* 1. Top Row: Urgency + Order ID on left, SLA Countdown on right */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-bold ${urgencyStyle.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
            {ticket.urgency}
          </span>
          {ticket.order_or_account_id && (
            <span className="truncate rounded-[5px] bg-[#F2EDE6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3B1319]">
              #{maskRefId(ticket.order_or_account_id, maskPii)}
            </span>
          )}
        </div>

        <div
          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[5px] px-2 py-0.5 font-mono text-[11px] font-bold ${
            sla.state === 'overdue'
              ? 'animate-sla-overdue bg-[#8D3A3C] text-white'
              : sla.state === 'amber'
                ? 'bg-[#F8EBDD] text-[#965F2F]'
                : sla.state === 'resolved'
                  ? 'bg-[#EAF0E7] text-[#5D7258]'
                  : 'bg-[#FAF9F6] text-[#280B0F]'
          }`}
        >
          {sla.state === 'overdue' ? (
            <ShieldAlert className="h-3 w-3 shrink-0" />
          ) : (
            <Clock className="h-3 w-3 shrink-0" />
          )}
          <span>{sla.label}</span>
        </div>
      </div>

      {/* 2. Title: Clean 1-2 line email subject */}
      <h3 className="mt-2.5 line-clamp-2 text-sm font-semibold leading-snug text-[#280B0F] group-hover:text-[#3B1319]">
        {ticket.subject}
      </h3>

      {/* 3. Subtitle: Sender name + 1-line summary preview */}
      <p className="mt-1.5 line-clamp-1 text-xs text-[#61564D]">
        <span className="font-semibold text-[#280B0F]">{senderDisplay}</span>
        {' — '}
        {ticket.summary}
      </p>

      {/* Thin Visual SLA Deadline Indicator */}
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#EAE5DD]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${sla.state === 'overdue' ? 100 : remainingPct}%` }}
        />
      </div>

      {/* 4. Bottom Row: Category/Stage pill + Single Primary Action */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="rounded-[5px] border border-[#EAE5DD] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-semibold text-[#61564D]">
          {ticket.category}
        </span>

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
