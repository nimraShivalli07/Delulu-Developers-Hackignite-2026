import {
  BarChart3,
  Flame,
  HelpCircle,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Moon,
  Receipt,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Eye,
  EyeOff,
  Sun,
  Trash2,
  X,
} from 'lucide-react'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', hint: 'SLA health & pie chart', icon: BarChart3, badgeKey: 'all' },
  { id: 'board', label: 'Action Board', hint: 'All workflow stages', icon: LayoutDashboard, badgeKey: 'all' },
  { id: 'urgency', label: 'Urgency Queue', hint: 'Critical → Low priority', icon: Flame, badgeKey: 'urgent' },
  { id: 'refunds', label: 'Refunds & Timers', hint: 'Least time left first', icon: Receipt, badgeKey: 'refunds' },
  { id: 'inquiries', label: 'Inquiries & FAQs', hint: 'Password & account help', icon: HelpCircle, badgeKey: 'inquiries' },
  { id: 'recommendations', label: 'Recommendations', hint: 'Feature ideas & feedback', icon: Lightbulb, badgeKey: 'recommendations' },
  { id: 'spam', label: 'Spam & Security', hint: 'Link & phishing checks', icon: ShieldAlert, badgeKey: 'spam' },
  { id: 'bin', label: 'Bin / Trash', hint: 'Deleted tickets & restore', icon: Trash2, badgeKey: 'bin' },
]

export default function Sidebar({
  activeSection,
  onSelectSection,
  counts,
  connected,
  maskPii,
  onToggleMaskPii,
  darkMode,
  onToggleDarkMode,
  userEmail,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) {
  const content = (
    <div className="flex h-full w-[248px] flex-col bg-[#3B1319] text-[#F8F1E9]">
      {/* Brand Wordmark */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <div>
          <span className="font-editorial text-xl font-bold tracking-tight text-white">
            Correspond
          </span>
          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[1.4px] text-[#C6B39A]">
            Triage Workspace
          </p>
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1 text-[#C6B39A] hover:bg-white/10 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Queues */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[1.2px] text-[#C6B39A]/80">
          Queues &amp; Desks
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeSection === item.id
          const count = counts[item.badgeKey] ?? 0
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id)
                if (mobileOpen) onCloseMobile()
              }}
              className={`flex w-full items-center justify-between rounded-[7px] px-3 py-2 text-left text-xs font-semibold transition ${
                active
                  ? 'bg-[#C6B39A] text-[#280B0F]'
                  : 'text-[#E5D8CC] hover:bg-[#52262B] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex flex-col">
                  <span>{item.label}</span>
                  <span
                    className={`text-[10px] font-normal ${
                      active ? 'text-[#280B0F]/75' : 'text-[#C6B39A]/75'
                    }`}
                  >
                    {item.hint}
                  </span>
                </span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  active
                    ? 'bg-[#3B1319] text-white'
                    : 'bg-white/10 text-[#E5D8CC]'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </nav>

      {/* Security, Theme & Account Controls */}
      <div className="space-y-2 border-t border-white/10 px-4 py-4">
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="flex w-full items-center justify-between rounded-[7px] border border-white/15 bg-[#52262B]/60 px-3 py-2 text-xs font-semibold text-[#F8F1E9] transition hover:bg-[#52262B]"
        >
          <span className="flex items-center gap-2">
            {darkMode ? <Sun className="h-3.5 w-3.5 text-[#C6B39A]" /> : <Moon className="h-3.5 w-3.5 text-[#C6B39A]" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </span>
          <span className="text-[10px] uppercase tracking-wider text-[#C6B39A]">
            {darkMode ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMaskPii}
          className="flex w-full items-center justify-between rounded-[7px] border border-white/15 bg-[#52262B]/60 px-3 py-2 text-xs font-semibold text-[#F8F1E9] transition hover:bg-[#52262B]"
        >
          <span className="flex items-center gap-2">
            {maskPii ? <EyeOff className="h-3.5 w-3.5 text-[#C6B39A]" /> : <Eye className="h-3.5 w-3.5 text-[#C6B39A]" />}
            <span>{maskPii ? 'PII Masked' : 'Mask PII'}</span>
          </span>
          <span className="text-[10px] uppercase tracking-wider text-[#C6B39A]">
            {maskPii ? 'ON' : 'OFF'}
          </span>
        </button>

        <div className="rounded-[8px] border border-white/10 bg-black/15 p-2.5 text-[11px] text-[#E5D8CC]">
          <div className="flex items-center gap-1.5 font-semibold text-[#C6B39A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Security &amp; Safety</span>
          </div>
          <p className="mt-1 leading-relaxed text-[#E5D8CC]/80">
            Local SQLite &bull; XSS-safe text rendering &bull; Grounded AI drafts
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold">
            <Lock className="h-3 w-3 text-[#C6B39A]" />
            <span className={connected ? 'text-[#A9CCB4]' : 'text-red-300'}>
              {connected ? 'DB: triage.db Connected' : 'Backend Offline'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-between rounded-[7px] border border-white/15 bg-black/20 px-3 py-1.5 text-[11px] font-semibold text-[#E5D8CC] transition hover:bg-[#52262B]"
        >
          <span className="truncate">{userEmail || 'admin@correspond.io'}</span>
          <LogOut className="h-3.5 w-3.5 shrink-0 text-[#C6B39A]" />
        </button>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden h-full shrink-0 lg:block">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  )
}
