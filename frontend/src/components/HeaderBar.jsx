import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  MailPlus,
  Settings,
  ShieldBan,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react'

export default function HeaderBar({
  connected,
  stats,
  loadingSample,
  onLoadSample,
  onOpenPaste,
  onOpenUpload,
  onOpenSla,
}) {
  const criticalHighCount =
    (stats?.by_urgency?.Critical || 0) + (stats?.by_urgency?.High || 0)
  const resolvedCount = stats?.by_status?.Resolved || 0

  const statCards = [
    {
      label: 'Total Tickets',
      value: stats?.total_tickets ?? 0,
      icon: Inbox,
      tone: 'text-slate-700 bg-slate-100',
    },
    {
      label: 'Critical / High',
      value: criticalHighCount,
      icon: Flame,
      tone: 'text-orange-700 bg-orange-50',
    },
    {
      label: 'Escalated Threads',
      value: stats?.escalated ?? 0,
      icon: TrendingUp,
      tone: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Overdue SLAs',
      value: stats?.overdue ?? 0,
      icon: AlertTriangle,
      tone: stats?.overdue > 0 ? 'text-red-700 bg-red-50' : 'text-slate-600 bg-slate-100',
      highlight: stats?.overdue > 0,
    },
    {
      label: 'Duplicates Blocked',
      value: stats?.duplicate_messages_blocked ?? 0,
      icon: ShieldBan,
      tone: 'text-violet-700 bg-violet-50',
    },
    {
      label: 'Resolved',
      value: resolvedCount,
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
    },
  ]

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                  Smart Email Triage &amp; Action Board
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    connected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                    }`}
                  />
                  {connected ? 'Backend Connected' : 'Offline'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Hybrid AI email classification, context-aware threading, duplicate prevention &amp; live SLA tracking
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadSample}
              disabled={loadingSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Inbox className="h-4 w-4 text-indigo-600" />
              {loadingSample ? 'Loading...' : 'Load Sample Inbox'}
            </button>

            <button
              type="button"
              onClick={onOpenPaste}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <MailPlus className="h-4 w-4" />
              + Paste Email
            </button>

            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-slate-600" />
              Upload CSV/JSON
            </button>

            <button
              type="button"
              onClick={onOpenSla}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <Settings className="h-4 w-4 text-slate-600" />
              SLA Settings
            </button>
          </div>
        </div>

        {/* Live Metrics Bar */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statCards.map((card) => {
            const Icon = card.icon
            return (
              <div
                key={card.label}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                  card.highlight
                    ? 'border-red-200 bg-red-50/40'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    {card.label}
                  </p>
                  <p
                    className={`mt-0.5 text-xl font-bold tabular-nums ${
                      card.highlight ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {card.value}
                  </p>
                </div>
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </header>
  )
}
