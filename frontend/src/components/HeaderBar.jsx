import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Inbox,
  Mail,
  MailPlus,
  Menu,
  Settings,
  ShieldBan,
  TrendingUp,
  Upload,
} from 'lucide-react'

const SECTION_DESCRIPTIONS = {
  dashboard: {
    eyebrow: 'EXECUTIVE TRIAGE OVERVIEW',
    title: 'Operations Dashboard & SLA Health',
    subtitle: 'Live deadline risk, category mix, urgency breakdown, and closest expiring tickets.',
  },
  board: {
    eyebrow: 'ALL INBOUND TRIAGE',
    title: 'Smart Email Triage & Action Board',
    subtitle: 'Sorted by urgency and least remaining SLA time across workflow stages.',
  },
  urgency: {
    eyebrow: 'PRIORITY ESCALATION QUEUE',
    title: 'Urgency Queue (Critical → High → Medium → Low)',
    subtitle: 'Active tickets ordered strictly by urgency rank and shortest SLA countdown.',
  },
  refunds: {
    eyebrow: 'BILLING & SLA COUNTDOWN DESK',
    title: 'Refunds & Timers Queue',
    subtitle: 'Sorted by least remaining SLA time first so urgent refunds are answered fastest.',
  },
  inquiries: {
    eyebrow: 'CUSTOMER SUPPORT HELPDESK',
    title: 'Inquiries & Account FAQs',
    subtitle: 'Password resets, 2FA setup, pricing, and compliance questions ready for reply.',
  },
  recommendations: {
    eyebrow: 'PRODUCT FEEDBACK & IDEAS',
    title: 'Recommendations & User Suggestions',
    subtitle: 'Customer feature recommendations and product improvement requests.',
  },
  spam: {
    eyebrow: 'THREAT & RESOURCE INSPECTION',
    title: 'Spam & Security Quarantine',
    subtitle: 'Automated URL, domain, and phishing trigger checks with safe plaintext preview.',
  },
  bin: {
    eyebrow: 'RECOVERABLE ARCHIVE',
    title: 'Bin / Deleted Tickets',
    subtitle: 'Soft-deleted tickets stored safely in triage.db — restore anytime.',
  },
}

export default function HeaderBar({
  activeSection,
  activeKpi,
  onSelectKpi,
  stats,
  loadingSample,
  onLoadSample,
  onOpenConnectMailbox,
  onOpenPaste,
  onOpenUpload,
  onOpenSla,
  onOpenMobileMenu,
}) {
  const meta = SECTION_DESCRIPTIONS[activeSection] || SECTION_DESCRIPTIONS.board
  const criticalHighCount =
    (stats?.by_urgency?.Critical || 0) + (stats?.by_urgency?.High || 0)
  const resolvedCount = stats?.by_status?.Resolved || 0

  const statCards = [
    { key: 'total', label: 'Total Tickets', value: stats?.total_tickets ?? 0, icon: Inbox, warn: false },
    { key: 'critical_high', label: 'Critical / High', value: criticalHighCount, icon: Flame, warn: false },
    { key: 'escalated', label: 'Escalated', value: stats?.escalated ?? 0, icon: TrendingUp, warn: false },
    {
      key: 'overdue',
      label: 'Overdue SLAs',
      value: stats?.overdue ?? 0,
      icon: AlertTriangle,
      warn: (stats?.overdue ?? 0) > 0,
    },
    { key: 'duplicates', label: 'Dups Blocked', value: stats?.duplicate_messages_blocked ?? 0, icon: ShieldBan, warn: false },
    { key: 'resolved', label: 'Resolved', value: resolvedCount, icon: CheckCircle2, warn: false },
  ]

  return (
    <header className="shrink-0 border-b border-[#EAE5DD] bg-[#FAF9F6]">
      <div className="px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="mt-1 rounded-[6px] border border-[#EAE5DD] bg-white p-2 text-[#3B1319] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
                {meta.eyebrow}
              </p>
              <h1 className="font-editorial mt-0.5 text-xl font-semibold tracking-tight text-[#280B0F] sm:text-2xl">
                {meta.title}
              </h1>
              <p className="mt-0.5 text-xs text-[#61564D]">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenConnectMailbox}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#C6B39A] bg-[#F2EDE6] px-3 py-2 text-xs font-semibold text-[#3B1319] transition hover:bg-[#EDE7DE]"
            >
              <Mail className="h-3.5 w-3.5 text-[#3B1319]" />
              Connect Real Email
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              disabled={loadingSample}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#EAE5DD] bg-white px-3 py-2 text-xs font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6] disabled:opacity-50"
            >
              <Inbox className="h-3.5 w-3.5 text-[#7B694E]" />
              {loadingSample ? 'Loading...' : 'Load Sample Inbox'}
            </button>

            <button
              type="button"
              onClick={onOpenPaste}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#3B1319] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#52262B]"
            >
              <MailPlus className="h-3.5 w-3.5" />
              + Paste Email
            </button>

            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#EAE5DD] bg-white px-3 py-2 text-xs font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6]"
            >
              <Upload className="h-3.5 w-3.5 text-[#7B694E]" />
              Upload CSV/JSON
            </button>

            <button
              type="button"
              onClick={onOpenSla}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#EAE5DD] bg-white px-3 py-2 text-xs font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6]"
            >
              <Settings className="h-3.5 w-3.5 text-[#7B694E]" />
              SLA Settings
            </button>
          </div>
        </div>

        {/* 6-Card Interactive KPI Metrics Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {statCards.map((card) => {
            const Icon = card.icon
            const isSelected = activeKpi === card.key
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => onSelectKpi(card.key)}
                aria-pressed={isSelected}
                className={`flex cursor-pointer items-center justify-between rounded-[8px] border px-3 py-2.5 text-left transition duration-200 hover:-translate-y-0.5 ${
                  card.warn
                    ? isSelected
                      ? 'border-[#8D3A3C] bg-[#F6E5E3] ring-2 ring-[#8D3A3C]/40'
                      : 'border-[#8D3A3C]/35 bg-[#F6E5E3] hover:border-[#8D3A3C]'
                    : isSelected
                      ? 'border-[#3B1319] bg-[#FAF7F2] ring-2 ring-[#3B1319]/25'
                      : 'border-[#EAE5DD] bg-white hover:border-[#7B694E]'
                }`}
              >
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#61564D]">
                    {card.label}
                  </p>
                  <p
                    className={`mt-0.5 text-lg font-bold tabular-nums ${
                      card.warn ? 'text-[#8D3A3C]' : 'text-[#280B0F]'
                    }`}
                  >
                    {card.value}
                  </p>
                </div>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-[7px] ${
                    card.warn
                      ? 'bg-[#8D3A3C] text-white'
                      : isSelected
                        ? 'bg-[#3B1319] text-white'
                        : 'bg-[#F2EDE6] text-[#3B1319]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </header>
  )
}
