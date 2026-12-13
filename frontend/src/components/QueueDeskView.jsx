import {
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import {
  URGENCY_RANK,
  URGENCY_STYLES,
  analyzeSecuritySignals,
  formatSlaCountdown,
  maskEmail,
  maskRefId,
} from '../utils'

export default function QueueDeskView({
  section,
  tickets,
  elapsedSeconds,
  maskPii,
  onSelectTicket,
  onAdvanceStatus,
  updatingId,
}) {
  const sorted = [...tickets].sort((a, b) => {
    const aRes = a.status === 'Resolved' ? 1 : 0
    const bRes = b.status === 'Resolved' ? 1 : 0
    if (aRes !== bRes) return aRes - bRes

    if (section === 'refunds') {
      return (a.remaining_sla_seconds - elapsedSeconds) - (b.remaining_sla_seconds - elapsedSeconds)
    }

    const rDiff = (URGENCY_RANK[a.urgency] ?? 99) - (URGENCY_RANK[b.urgency] ?? 99)
    if (rDiff !== 0) return rDiff
    return (a.remaining_sla_seconds - elapsedSeconds) - (b.remaining_sla_seconds - elapsedSeconds)
  })

  if (sorted.length === 0) {
    return (
      <div className="px-4 py-8 sm:px-6">
        <div className="glass-empty-box rounded-[10px] border border-dashed border-[#C6B39A]/70 p-10 text-center">
          <p className="font-editorial text-lg font-semibold text-[#280B0F]">
            No emails in this queue
          </p>
          <p className="mt-1 text-xs text-[#61564D]">
            Use Actions / Import or + Paste Email to ingest tickets into this queue.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="px-4 py-4 sm:px-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {sorted.map((ticket) => {
          const sla = formatSlaCountdown(ticket.remaining_sla_seconds, elapsedSeconds, ticket.status)
          const urgencyStyle = URGENCY_STYLES[ticket.urgency] || URGENCY_STYLES.Low
          const security = section === 'spam' ? analyzeSecuritySignals(ticket) : null
          const senderDisplay = maskPii
            ? maskEmail(ticket.sender_email, true)
            : ticket.sender_name || ticket.sender_email.split('@')[0]

          return (
            <div
              key={ticket.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectTicket(ticket)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectTicket(ticket)
                }
              }}
              className={`glass-kanban-card cursor-pointer rounded-[9px] border border-[#EAE5DD]/80 border-l-4 ${urgencyStyle.border} p-4 shadow-xs transition duration-200 hover:-translate-y-0.5`}
            >
              {/* 1. Top Row: Urgency + Order ID on left, SLA timer on right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-bold ${urgencyStyle.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
                    {ticket.urgency}
                  </span>
                  {ticket.order_or_account_id && (
                    <span className="rounded-[5px] bg-[#F2EDE6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3B1319]">
                      #{maskRefId(ticket.order_or_account_id, maskPii)}
                    </span>
                  )}
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 font-mono text-[11px] font-bold ${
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
                    <ShieldAlert className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {sla.label}
                </span>
              </div>

              {/* 2. Title */}
              <h3 className="mt-2.5 line-clamp-2 text-sm font-semibold text-[#280B0F]">
                {ticket.subject}
              </h3>

              {/* 3. Subtitle */}
              <p className="mt-1.5 line-clamp-1 text-xs text-[#61564D]">
                <span className="font-semibold text-[#280B0F]">{senderDisplay}</span>
                {' — '}
                {ticket.summary}
              </p>

              {/* Spam Security Resource Checks */}
              {security && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {security.checks.map((chk) => (
                    <span
                      key={chk.label}
                      title={chk.detail}
                      className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-semibold ${
                        chk.risk === 'high'
                          ? 'border-[#8D3A3C]/30 bg-[#F6E5E3] text-[#8D3A3C]'
                          : chk.risk === 'warn'
                            ? 'border-[#B77A42]/30 bg-[#F8EBDD] text-[#965F2F]'
                            : 'border-[#60765B]/25 bg-[#EAF0E7] text-[#5D7258]'
                      }`}
                    >
                      {chk.risk === 'safe' ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <ShieldAlert className="h-3 w-3" />
                      )}
                      {chk.label}
                    </span>
                  ))}
                </div>
              )}

              {/* 4. Bottom Row: Stage pill + Single Primary Action */}
              <div className="mt-3 flex items-center justify-between border-t border-[#EAE5DD] pt-2.5">
                <span className="rounded-[5px] border border-[#EAE5DD] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-semibold text-[#61564D]">
                  {ticket.status}
                </span>
                {ticket.status !== 'Resolved' && (
                  <button
                    type="button"
                    disabled={updatingId === ticket.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      onAdvanceStatus(ticket.id, 'Resolved')
                    }}
                    className="inline-flex items-center gap-1 rounded-[6px] bg-[#3B1319] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {section === 'spam' ? 'Quarantine & Resolve' : 'Quick Resolve'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
