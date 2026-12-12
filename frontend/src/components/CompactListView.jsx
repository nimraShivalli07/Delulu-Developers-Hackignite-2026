import { ArrowRight, Clock, Layers, ShieldAlert, ShieldBan } from 'lucide-react'
import {
  CATEGORY_STYLES,
  NEXT_STATUS,
  NEXT_STATUS_LABEL,
  SENTIMENT_STYLES,
  URGENCY_STYLES,
  formatSlaCountdown,
} from '../utils'

export default function CompactListView({
  tickets,
  elapsedSeconds,
  onSelectTicket,
  onAdvanceStatus,
  updatingId,
}) {
  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
            <tbody className="divide-y divide-slate-100">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-400">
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
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold ${urgencyStyle.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
                          {ticket.urgency}
                        </span>
                      </td>

                      <td className="max-w-md px-4 py-3">
                        <p className="font-semibold text-slate-900">{ticket.subject}</p>
                        <p className="mt-0.5 line-clamp-1 text-slate-500">{ticket.summary}</p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 font-semibold ${categoryStyle}`}
                          >
                            {ticket.category} &bull; {Math.round((ticket.confidence ?? 0) * 100)}%
                          </span>
                          <span
                            className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${sentimentStyle}`}
                          >
                            {ticket.sentiment}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-800">
                          {ticket.sender_name || ticket.sender_email}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{ticket.sender_email}</span>
                          {ticket.order_or_account_id && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700">
                              {ticket.order_or_account_id}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1">
                          {hasThread && (
                            <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                              <Layers className="h-3 w-3" />
                              {ticket.message_count} Emails
                              {ticket.is_escalated ? ' • Escalated' : ''}
                            </span>
                          )}
                          {hasDup && (
                            <span className="inline-flex items-center gap-1 rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">
                              <ShieldBan className="h-3 w-3" />
                              Dup Blocked
                            </span>
                          )}
                          {!hasThread && !hasDup && (
                            <span className="text-slate-400">Single msg</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-bold ${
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
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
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
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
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
