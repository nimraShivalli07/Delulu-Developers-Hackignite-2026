import {
  CheckCircle2,
  Clock,
  Hash,
  Lightbulb,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
  // Sort rules tailored to each desk
  const sorted = [...tickets].sort((a, b) => {
    const aRes = a.status === 'Resolved' ? 1 : 0
    const bRes = b.status === 'Resolved' ? 1 : 0
    if (aRes !== bRes) return aRes - bRes

    // Refunds Desk: strictly least remaining SLA timer first so urgent refunds get replied fastest!
    if (section === 'refunds') {
      return (a.remaining_sla_seconds - elapsedSeconds) - (b.remaining_sla_seconds - elapsedSeconds)
    }

    // Urgency Queue & other desks: Critical -> High -> Medium -> Low, then least remaining SLA first
    const rDiff = (URGENCY_RANK[a.urgency] ?? 99) - (URGENCY_RANK[b.urgency] ?? 99)
    if (rDiff !== 0) return rDiff
    return (a.remaining_sla_seconds - elapsedSeconds) - (b.remaining_sla_seconds - elapsedSeconds)
  })

  if (sorted.length === 0) {
    return (
      <div className="px-4 py-8 sm:px-6">
        <div className="rounded-[10px] border border-dashed border-[#C6B39A] bg-white p-10 text-center">
          <p className="font-editorial text-lg font-semibold text-[#280B0F]">
            No emails in this queue yet
          </p>
          <p className="mt-1 text-xs text-[#61564D]">
            Load the sample inbox or paste/upload a new email to see items appear here automatically.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3 px-4 py-4 sm:px-6">
      {section === 'refunds' && (
        <div className="flex items-center justify-between rounded-[8px] border border-[#B77A42]/30 bg-[#F8EBDD] px-4 py-2.5 text-xs text-[#965F2F]">
          <span className="font-semibold">
            Refund SLA Priority Active: sorted by least remaining time first so expiring refunds are answered fastest.
          </span>
          <span className="font-mono font-bold">{sorted.length} refund(s)</span>
        </div>
      )}

      {section === 'spam' && (
        <div className="flex items-center justify-between rounded-[8px] border border-[#8D3A3C]/25 bg-[#F6E5E3] px-4 py-2.5 text-xs text-[#8D3A3C]">
          <span className="font-semibold">
            Security Sandbox Active: external URLs are neutralized as plaintext and checked against phishing/domain rules.
          </span>
          <span className="font-mono font-bold">{sorted.length} flagged</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {sorted.map((ticket) => {
          const sla = formatSlaCountdown(ticket.remaining_sla_seconds, elapsedSeconds, ticket.status)
          const urgencyStyle = URGENCY_STYLES[ticket.urgency] || URGENCY_STYLES.Low
          const security = section === 'spam' ? analyzeSecuritySignals(ticket) : null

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
              className={`cursor-pointer rounded-[9px] border border-[#EAE5DD] border-l-4 ${urgencyStyle.border} bg-white p-4 transition hover:bg-[#FAF7F2]`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-bold ${urgencyStyle.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${urgencyStyle.dot}`} />
                    {ticket.urgency}
                  </span>
                  <span className="rounded-[5px] border border-[#EAE5DD] bg-[#F2EDE6] px-2 py-0.5 text-[11px] font-semibold text-[#3B1319]">
                    {ticket.status}
                  </span>
                  {ticket.order_or_account_id && (
                    <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#EAE5DD] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3B1319]">
                      <Hash className="h-3 w-3 text-[#7B694E]" />
                      {maskRefId(ticket.order_or_account_id, maskPii)}
                    </span>
                  )}
                </div>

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
              </div>

              <h3 className="mt-2.5 text-sm font-bold text-[#280B0F]">{ticket.subject}</h3>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-[#61564D]">
                <Mail className="h-3.5 w-3.5 text-[#766D62]" />
                <span>
                  {maskPii
                    ? maskEmail(ticket.sender_email, true)
                    : `${ticket.sender_name || 'Customer'} (${ticket.sender_email})`}
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-[#61564D]">{ticket.summary}</p>

              {/* Spam Security Resource Checks */}
              {security && (
                <div className="mt-3 rounded-[7px] border border-[#EAE5DD] bg-[#FAF9F6] p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#61564D]">
                    Automated Resource &amp; Phishing Checks
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                </div>
              )}

              {/* Recommendations / Inquiry Preview Footer */}
              {section === 'recommendations' && (
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#5D7258]">
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>Logged for product roadmap review</span>
                </div>
              )}

              {section === 'inquiries' && ticket.draft_reply && (
                <div className="mt-2.5 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-2 text-[11px] text-[#61564D]">
                  <span className="inline-flex items-center gap-1 font-bold text-[#3B1319]">
                    <Sparkles className="h-3 w-3 text-[#7B694E]" />
                    Suggested Reply Ready — click to edit &amp; send
                  </span>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-[#EAE5DD] pt-2.5">
                <span className="text-[11px] font-medium text-[#766D62]">
                  Click card to open thread &amp; reply draft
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
