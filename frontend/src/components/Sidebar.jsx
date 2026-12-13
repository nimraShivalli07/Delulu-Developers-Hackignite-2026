import { useRef, useState } from 'react'
import {
  BarChart3,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Moon,
  Receipt,
  ShieldAlert,
  ShieldOff,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import SidebarPatternCanvas from './SidebarPatternCanvas'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3, badgeKey: 'all' },
  { id: 'board', label: 'Action Board', icon: LayoutDashboard, badgeKey: 'all' },
  { id: 'urgency', label: 'Urgency Queue', icon: Flame, badgeKey: 'urgent' },
  { id: 'refunds', label: 'Refunds & Timers', icon: Receipt, badgeKey: 'refunds' },
  { id: 'inquiries', label: 'Inquiries & FAQs', icon: HelpCircle, badgeKey: 'inquiries' },
  { id: 'recommendations', label: 'Recommendations', icon: Lightbulb, badgeKey: 'recommendations' },
  { id: 'spam', label: 'Spam & Security', icon: ShieldAlert, badgeKey: 'spam' },
  { id: 'bin', label: 'Bin / Trash', icon: Trash2, badgeKey: 'bin' },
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
  fontSize,
  onChangeFontSize,
  userEmail,
  onLogout,
  onDisconnectPurge,
  mobileOpen,
  onCloseMobile,
}) {
  const [confirmPurge, setConfirmPurge] = useState(false)
  const sidebarRef = useRef(null)
  const content = (
    <div
      ref={sidebarRef}
      data-sidebar-panel="true"
      className="relative flex h-full w-[240px] flex-col overflow-hidden bg-[#3B1319] text-[#F8F1E9]"
    >
      <SidebarPatternCanvas containerRef={sidebarRef} />

      {/* Brand Wordmark */}
      <div className="relative z-10 flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <span className="font-editorial text-xl font-bold tracking-tight text-white">
            Correspond IQ
          </span>
          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[1.4px] text-[#C6B39A]">
            Smart Email Triage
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

      {/* Crisp Single-Row Navigation Queues */}
      <nav className="relative z-10 flex-1 space-y-1 overflow-y-auto px-3 py-4">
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
                <span>{item.label}</span>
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

      {/* Compact Footer Controls */}
      <div className="relative z-10 space-y-2 border-t border-white/10 px-3.5 py-3.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[6px] border border-white/15 bg-[#52262B]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#F8F1E9] transition hover:bg-[#52262B]"
            title="Toggle Dark Mode"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 text-[#C6B39A]" /> : <Moon className="h-3.5 w-3.5 text-[#C6B39A]" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMaskPii}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[6px] border border-white/15 bg-[#52262B]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#F8F1E9] transition hover:bg-[#52262B]"
            title="Mask PII"
          >
            {maskPii ? <EyeOff className="h-3.5 w-3.5 text-[#C6B39A]" /> : <Eye className="h-3.5 w-3.5 text-[#C6B39A]" />}
            <span>{maskPii ? 'Masked' : 'Mask PII'}</span>
          </button>
        </div>

        {/* Font Size Preference */}
        <div className="flex items-center justify-between rounded-[6px] border border-white/15 bg-[#52262B]/40 px-2.5 py-1 text-[11px]">
          <span className="font-semibold text-[#E5D8CC]">Text Size</span>
          <div className="inline-flex items-center gap-1">
            {[
              ['sm', 'A-'],
              ['md', 'A'],
              ['lg', 'A+'],
            ].map(([sizeKey, label]) => (
              <button
                key={sizeKey}
                type="button"
                onClick={() => onChangeFontSize(sizeKey)}
                className={`rounded px-1.5 py-0.5 text-[11px] font-bold transition ${
                  fontSize === sizeKey
                    ? 'bg-[#C6B39A] text-[#280B0F]'
                    : 'text-[#E5D8CC] hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Single-line DB Status Indicator */}
        <div className="flex items-center gap-2 px-1 pt-0.5 text-[11px] font-medium">
          <span
            className={`h-2 w-2 rounded-full ${
              connected ? 'bg-[#7FA389]' : 'bg-red-400'
            }`}
          />
          <span className={connected ? 'text-[#E5D8CC]' : 'text-red-300'}>
            {connected ? 'Local DB Connected' : 'Backend Offline'}
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-between rounded-[7px] border border-white/15 bg-black/20 px-3 py-1.5 text-[11px] font-semibold text-[#E5D8CC] transition hover:bg-[#52262B]"
        >
          <span className="truncate">{userEmail || 'admin@correspond.io'}</span>
          <LogOut className="h-3.5 w-3.5 shrink-0 text-[#C6B39A]" />
        </button>

        {confirmPurge ? (
          <div className="space-y-1.5 rounded-[7px] border border-red-400/40 bg-red-950/50 p-2 text-[11px]">
            <p className="font-semibold text-red-100">Revoke tokens &amp; delete all tickets?</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmPurge(false)
                  onDisconnectPurge()
                }}
                className="flex-1 rounded bg-[#8D3A3C] py-1 font-bold text-white hover:opacity-90"
              >
                Confirm Purge
              </button>
              <button
                type="button"
                onClick={() => setConfirmPurge(false)}
                className="rounded border border-white/20 px-2 py-1 text-[#E5D8CC]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmPurge(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-[7px] border border-red-300/25 bg-red-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 transition hover:bg-red-900/40"
          >
            <ShieldOff className="h-3.5 w-3.5" />
            <span>Disconnect &amp; Delete Data</span>
          </button>
        )}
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
