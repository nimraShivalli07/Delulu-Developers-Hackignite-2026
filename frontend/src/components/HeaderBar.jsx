import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  Flame,
  Inbox,
  Mail,
  MailPlus,
  Menu,
  RefreshCw,
  Send,
  Settings,
  ShieldBan,
  TrendingUp,
  Upload,
} from 'lucide-react'

const SECTION_TITLES = {
  dashboard: 'Operations Dashboard',
  board: 'Smart Email Triage',
  urgency: 'Urgency Queue',
  refunds: 'Refunds & Timers Queue',
  inquiries: 'Inquiries & FAQs',
  recommendations: 'Recommendations',
  spam: 'Spam & Security',
  bin: 'Bin / Trash',
}

export default function HeaderBar({
  activeSection,
  activeKpi,
  onSelectKpi,
  stats,
  loadingSample,
  syncingInbox,
  onSyncInboxNow,
  onLoadSample,
  onOpenConnectMailbox,
  onOpenCompose,
  onOpenPaste,
  onOpenUpload,
  onOpenSla,
  onExportCsv,
  onOpenMobileMenu,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onEsc)
    }
  }, [])

  const title = SECTION_TITLES[activeSection] || SECTION_TITLES.board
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
    <header className="glass-header shrink-0 border-b border-[#EAE5DD]/75">
      <div className="px-4 py-3.5 sm:px-6">
        {/* Clean Single-Line Title + Primary CTA + Consolidated Actions Menu */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="rounded-[6px] border border-[#EAE5DD] bg-white p-1.5 text-[#3B1319] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-editorial text-xl font-semibold tracking-tight text-[#280B0F] sm:text-2xl">
              {title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Manual Sync Inbox Now Button */}
            <button
              type="button"
              disabled={syncingInbox}
              onClick={onSyncInboxNow}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#C6B39A] bg-[#F2EDE6] px-2.5 py-1.5 text-[11px] font-semibold text-[#3B1319] transition hover:bg-[#EDE7DE] disabled:opacity-50 sm:px-3 sm:py-2 sm:text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#3B1319] ${syncingInbox ? 'animate-spin' : ''}`} />
              <span className="sm:hidden">{syncingInbox ? 'Syncing' : 'Sync'}</span>
              <span className="hidden sm:inline">{syncingInbox ? 'Syncing...' : 'Sync Inbox Now'}</span>
            </button>

            {/* Consolidated Actions / Import Dropdown */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#EAE5DD] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6] sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs"
              >
                <span className="sm:hidden">Menu</span>
                <span className="hidden sm:inline">Actions / Import</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#7B694E]" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 z-40 mt-1.5 w-52 rounded-[8px] border border-[#EAE5DD] bg-white py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onOpenConnectMailbox()
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#280B0F] hover:bg-[#FAF7F2]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#7B694E]" />
                    Connect Real Email
                  </button>
                  <button
                    type="button"
                    disabled={loadingSample}
                    onClick={() => {
                      setMenuOpen(false)
                      onLoadSample()
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#280B0F] hover:bg-[#FAF7F2] disabled:opacity-50"
                  >
                    <Inbox className="h-3.5 w-3.5 text-[#7B694E]" />
                    {loadingSample ? 'Loading Sample...' : 'Load Sample Inbox'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onOpenUpload()
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#280B0F] hover:bg-[#FAF7F2]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#7B694E]" />
                    Upload CSV / JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onExportCsv()
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#280B0F] hover:bg-[#FAF7F2]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#7B694E]" />
                    Export CSV
                  </button>
                  <div className="my-1 border-t border-[#EAE5DD]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onOpenSla()
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#280B0F] hover:bg-[#FAF7F2]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#7B694E]" />
                    SLA Settings
                  </button>
                </div>
              )}
            </div>

            {/* Compose Live Email CTA */}
            <button
              type="button"
              onClick={onOpenCompose}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#3B1319]/25 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#3B1319] transition hover:bg-[#FAF7F2] sm:px-3 sm:py-2 sm:text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Compose
            </button>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={onOpenPaste}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#3B1319] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#52262B] sm:px-3.5 sm:py-2 sm:text-xs"
            >
              <MailPlus className="h-3.5 w-3.5" />
              <span className="sm:hidden">Paste</span>
              <span className="hidden sm:inline">+ Paste Email</span>
            </button>
          </div>
        </div>

        {/* Compact Single-Row Horizontal KPI Pills */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {statCards.map((card) => {
            const Icon = card.icon
            const isSelected = activeKpi === card.key
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => onSelectKpi(card.key)}
                aria-pressed={isSelected}
                className={`flex cursor-pointer items-center justify-between rounded-[7px] border px-3 py-1.5 text-left transition duration-150 hover:-translate-y-0.5 ${
                  card.warn
                    ? isSelected
                      ? 'glass-kpi-warn border-[#8D3A3C] ring-2 ring-[#8D3A3C]/40'
                      : 'glass-kpi-warn border-[#8D3A3C]/45 hover:border-[#8D3A3C]'
                    : isSelected
                      ? 'glass-kpi-active border-[#3B1319] ring-2 ring-[#3B1319]/25'
                      : 'glass-kpi border-[#EAE5DD]/80 hover:border-[#7B694E]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      card.warn ? 'text-[#8D3A3C]' : 'text-[#7B694E]'
                    }`}
                  />
                  <span className="truncate text-[11px] font-bold uppercase tracking-wide text-[#61564D]">
                    {card.label}
                  </span>
                </div>
                <span
                  className={`ml-2 text-sm font-bold tabular-nums ${
                    card.warn ? 'text-[#8D3A3C]' : 'text-[#280B0F]'
                  }`}
                >
                  {card.value}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </header>
  )
}
