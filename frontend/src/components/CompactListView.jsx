import { ArrowRight, Clock, Layers, ShieldAlert, ShieldBan } from 'lucide-react'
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

export default function CompactListView({
  tickets,
  elapsedSeconds,
  maskPii,
  onSelectTicket,
  onAdvanceStatus,
  updatingId,
}) {
  return (
    <div className="px-4 py-4 sm:px-6">
      <div className="glass-bar overflow-hidden rounded-[9px] border border-[#EAE5DD]/75 shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#EAE5DD]/75 text-left text-xs">
            <thead className="bg-[#FAF9F6]/55 text-[11px] font-bold uppercase tracking-wider text-[#61564D] backdrop-blur-sm">
              <tr>
                <th className="px-4 py-3">Urgency</th>
                <th className="px-4 py-3">Ticket &amp; Summary</th>
                <th className="px-4 py-3">Category / AI</th>
                <th className="px-4 py-3">Sender &amp; Ref ID</th>
                <th className="px-4 py-3">Thread Flags</th>
                <th className="px-4 py-3">SLA Timer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE5DD]">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-[#61564D]">
                    No tickets match the current filters.
                  </td>
                </tr>
              ) : (
                tickets.map((ticket) => {
                  const urgencyStyle = URGENCY_STYLES[ticket.urgency] || URGENCY_STYLES.Low
                  const categoryStyle =
                    CATEGORY_STYLES[ticket.category] || CATEGORY_STYLES['General Inquiry']
                  const sentimentStyle =
                    SENTIMENT_STYLES[ticket.sentiment] || SENTIMENT_STYLES.Neutral
                  const sla = formatSlaCountdown(
                    ticket.remaining_sla_seconds,
                    elapsedSeconds,
                    ticket.status
                  )
                  const nextStatus = NEXT_STATUS[ticket.status]
                  const nextLabel = NEXT_STATUS_LABEL[ticket.status]
                  const hasThread = ticket.is_escalated || ticket.message_count > 1
                  const hasDup =
                    ticket.duplicate_count > 0 ||
                    (ticket.messages || []).some((m) => m.is_duplicate)

                  return (
                    <tr
                      key={ticket.id}
                      onClick={() => onSelectTicket(ticket)}
                      className="cursor-pointer transition hover:bg-[#FAF7F2]/60"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 font-bold ${urgencyStyle.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
                          {ticket.urgency}
                        </span>
                      </td>

                      <td className="max-w-md px-4 py-3">
                        <p className="font-bold text-[#280B0F]">{ticket.subject}</p>
                        <p className="mt-0.5 line-clamp-1 text-[#61564D]">{ticket.summary}</p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-[5px] border px-2 py-0.5 font-semibold ${categoryStyle}`}
                          >
                            {ticket.category} &bull; {Math.round((ticket.confidence ?? 0) * 100)}%
                          </span>
                          <span
                            className={`inline-flex rounded-[5px] border px-1.5 py-0.5 text-[10px] font-medium ${sentimentStyle}`}
                          >
                            {ticket.sentiment}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-[#280B0F]">
                          {maskPii
                            ? maskEmail(ticket.sender_email, true)
                            : ticket.sender_name || ticket.sender_email}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#61564D]">
                          <span>{maskEmail(ticket.sender_email, maskPii)}</span>
                          {ticket.order_or_account_id && (
                            <span className="rounded bg-[#F2EDE6] px-1.5 py-0.5 font-mono font-semibold text-[#3B1319]">
                              {maskRefId(ticket.order_or_account_id, maskPii)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1">
                          {hasThread && (
                            <span className="inline-flex items-center gap-1 rounded border border-[#C6B39A] bg-[#F2EDE6] px-1.5 py-0.5 text-[11px] font-semibold text-[#3B1319]">
                              <Layers className="h-3 w-3" />
                              {ticket.message_count} Emails
                              {ticket.is_escalated ? ' • Escalated' : ''}
                            </span>
                          )}
                          {hasDup && (
                            <span className="inline-flex items-center gap-1 rounded border border-[#8D3A3C]/25 bg-[#F6E5E3] px-1.5 py-0.5 text-[11px] font-semibold text-[#8D3A3C]">
                              <ShieldBan className="h-3 w-3" />
                              Dup Blocked
                            </span>
                          )}
                          {!hasThread && !hasDup && (
                            <span className="text-[#766D62]">Single msg</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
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
                            <ShieldAlert className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          {sla.label}
                        </span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-full border border-[#EAE5DD] bg-[#F2EDE6] px-2.5 py-0.5 font-semibold text-[#3B1319]">
                          {ticket.status}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {nextStatus && (
                          <button
                            type="button"
                            disabled={updatingId === ticket.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              onAdvanceStatus(ticket.id, nextStatus)
                            }}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-1 font-semibold text-[#3B1319] hover:border-[#7B694E] hover:bg-[#EDE7DE] disabled:opacity-50"
                          >
                            {updatingId === ticket.id ? 'Moving...' : nextLabel}
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
