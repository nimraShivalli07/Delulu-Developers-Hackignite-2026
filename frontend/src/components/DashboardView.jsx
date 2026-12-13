import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, Flame, Layers, ShieldBan } from 'lucide-react'
import { CATEGORY_STYLES, formatSlaCountdown, maskPiiText } from '../utils'

export default function DashboardView({
  tickets,
  stats,
  elapsedSeconds,
  maskPii,
  onSelectTicket,
  onNavigateSection,
  onFilterUrgency,
}) {
  const [hoveredUrgency, setHoveredUrgency] = useState(null)
  const total = tickets.length || 1

  const overdueTickets = tickets.filter(
    (t) => t.status !== 'Resolved' && t.remaining_sla_seconds - elapsedSeconds < 0
  )
  const atRiskTickets = tickets.filter((t) => {
    const rem = t.remaining_sla_seconds - elapsedSeconds
    return t.status !== 'Resolved' && rem >= 0 && rem < 3600
  })
  const onTrackTickets = tickets.filter(
    (t) => t.status !== 'Resolved' && t.remaining_sla_seconds - elapsedSeconds >= 3600
  )
  const resolvedTickets = tickets.filter((t) => t.status === 'Resolved')

  const slaBuckets = [
    { label: 'Overdue', count: overdueTickets.length, color: 'bg-[#8D3A3C]', text: 'text-[#8D3A3C]' },
    { label: 'At Risk (<1h)', count: atRiskTickets.length, color: 'bg-[#B77A42]', text: 'text-[#965F2F]' },
    { label: 'On Track', count: onTrackTickets.length, color: 'bg-[#60765B]', text: 'text-[#5D7258]' },
    { label: 'Resolved', count: resolvedTickets.length, color: 'bg-[#3B1319]', text: 'text-[#3B1319]' },
  ]

  const categories = ['Bug Report', 'Refund Request', 'General Inquiry', 'Recommendations', 'Spam']
  const urgencies = [
    { name: 'Critical', color: '#8D3A3C' },
    { name: 'High', color: '#B77A42' },
    { name: 'Medium', color: '#7B694E' },
    { name: 'Low', color: '#60765B' },
  ]

  const urgencyCounts = urgencies.map((u) => ({
    ...u,
    count: stats?.by_urgency?.[u.name] ?? tickets.filter((t) => t.urgency === u.name).length,
  }))
  const urgencyTotal = urgencyCounts.reduce((acc, u) => acc + u.count, 0) || 1
  const radius = 50
  const circumference = 2 * Math.PI * radius
  let runningOffset = 0
  const slices = urgencyCounts.map((u) => {
    const pct = (u.count / urgencyTotal) * 100
    const dash = (u.count / urgencyTotal) * circumference
    const slice = {
      ...u,
      pct: Math.round(pct),
      dash,
      offset: -runningOffset,
    }
    runningOffset += dash
    return slice
  })
  const activeSlice = slices.find((s) => s.name === hoveredUrgency) || null

  const urgentWatchlist = [...tickets]
    .filter((t) => t.status !== 'Resolved')
    .sort((a, b) => a.remaining_sla_seconds - b.remaining_sla_seconds)
    .slice(0, 4)

  return (
    <div className="space-y-5 px-4 py-4 sm:px-6">
      {/* Top Row: SLA Health + Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="glass-bar rounded-[10px] border border-[#EAE5DD]/75 p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#EAE5DD] pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
                LIVE DEADLINE HEALTH
              </p>
              <h2 className="font-editorial text-lg font-semibold text-[#280B0F]">
                SLA &amp; Breach Overview
              </h2>
            </div>
            <Clock className="h-5 w-5 text-[#7B694E]" />
          </div>

          <div className="mt-4 space-y-3">
            {slaBuckets.map((b) => {
              const pct = Math.round((b.count / total) * 100)
              return (
                <div key={b.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className={`font-bold ${b.text}`}>{b.label}</span>
                    <span className="font-mono font-semibold text-[#61564D]">
                      {b.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F2EDE6]">
                    <div
                      className={`h-full rounded-full ${b.color} transition-all duration-500`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="glass-bar rounded-[10px] border border-[#EAE5DD]/75 p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#EAE5DD] pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
                CLASSIFICATION MIX
              </p>
              <h2 className="font-editorial text-lg font-semibold text-[#280B0F]">
                Tickets by Category &amp; Urgency
              </h2>
            </div>
            <Flame className="h-5 w-5 text-[#8D3A3C]" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#61564D]">
                Categories
              </p>
              {categories.map((cat) => {
                const count = stats?.by_category?.[cat] ?? tickets.filter((t) => t.category === cat).length
                return (
                  <div key={cat} className="flex items-center justify-between text-xs">
                    <span
                      className={`rounded-[5px] border px-2 py-0.5 font-semibold ${
                        CATEGORY_STYLES[cat] || 'bg-[#F2EDE6] text-[#3B1319]'
                      }`}
                    >
                      {cat}
                    </span>
                    <span className="font-mono font-bold text-[#280B0F]">{count}</span>
                  </div>
                )
              })}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#61564D]">
                  Urgency Pie Chart
                </p>
                <span className="text-[10px] font-medium text-[#7B694E]">
                  Hover or click slice
                </span>
              </div>
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="relative h-36 w-36 shrink-0">
                  <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#EAE5DD"
                      strokeWidth="22"
                    />
                    {slices.map((s) => {
                      if (s.count === 0) return null
                      const isActive = hoveredUrgency === s.name
                      return (
                        <circle
                          key={s.name}
                          cx="70"
                          cy="70"
                          r={radius}
                          fill="none"
                          stroke={s.color}
                          strokeWidth={isActive ? 26 : 22}
                          strokeDasharray={`${s.dash} ${circumference}`}
                          strokeDashoffset={s.offset}
                          className="cursor-pointer transition-all duration-200"
                          style={{
                            opacity: hoveredUrgency && !isActive ? 0.55 : 1,
                          }}
                          onMouseEnter={() => setHoveredUrgency(s.name)}
                          onMouseLeave={() => setHoveredUrgency(null)}
                          onClick={() => onFilterUrgency?.(s.name)}
                        />
                      )
                    })}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-bold tabular-nums text-[#280B0F]">
                      {activeSlice ? activeSlice.count : urgencyTotal}
                    </span>
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: activeSlice ? activeSlice.color : '#61564D' }}
                    >
                      {activeSlice ? `${activeSlice.name} (${activeSlice.pct}%)` : 'Total'}
                    </span>
                  </div>
                </div>

                <div className="w-full flex-1 space-y-1.5">
                  {slices.map((u) => {
                    const isActive = hoveredUrgency === u.name
                    return (
                      <button
                        key={u.name}
                        type="button"
                        onMouseEnter={() => setHoveredUrgency(u.name)}
                        onMouseLeave={() => setHoveredUrgency(null)}
                        onClick={() => onFilterUrgency?.(u.name)}
                        className={`flex w-full items-center justify-between rounded-[6px] px-2 py-1 text-xs transition ${
                          isActive ? 'bg-[#F2EDE6]' : 'hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#280B0F]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: u.color }}
                          />
                          {u.name}
                        </span>
                        <span className="font-mono font-bold text-[#61564D]">
                          {u.count} ({u.pct}%)
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: Top Expiring / Overdue Watchlist */}
      <section className="glass-bar rounded-[10px] border border-[#EAE5DD]/75 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE5DD] pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
              IMMEDIATE ATTENTION
            </p>
            <h2 className="font-editorial text-lg font-semibold text-[#280B0F]">
              Closest SLA Deadlines
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('board')}
            className="rounded-[6px] bg-[#3B1319] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#52262B]"
          >
            Open Full Action Board
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {urgentWatchlist.length === 0 ? (
            <div className="col-span-2 flex items-center justify-center gap-2 py-8 text-xs text-[#61564D]">
              <CheckCircle2 className="h-4 w-4 text-[#60765B]" />
              <span>All open tickets are resolved!</span>
            </div>
          ) : (
            urgentWatchlist.map((t) => {
              const sla = formatSlaCountdown(t.remaining_sla_seconds, elapsedSeconds, t.status)
              const totalSec = Math.max(1, (t.sla_hours || 24) * 3600)
              const remSec = t.remaining_sla_seconds - elapsedSeconds
              const pct = Math.max(0, Math.min(100, Math.round((remSec / totalSec) * 100)))
              const barColor =
                sla.state === 'overdue'
                  ? 'bg-[#8D3A3C]'
                  : sla.state === 'amber' || pct < 35
                    ? 'bg-[#B77A42]'
                    : 'bg-[#60765B]'

              return (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectTicket(t)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectTicket(t)
                    }
                  }}
                  className="glass-kanban-card cursor-pointer rounded-[8px] border border-[#EAE5DD]/75 p-3.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#3B1319]">
                      #{t.id} &bull; {t.urgency} &bull; {t.category}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                        sla.state === 'overdue'
                          ? 'animate-sla-overdue bg-[#8D3A3C] text-white'
                          : 'bg-white text-[#280B0F]'
                      }`}
                    >
                      {sla.label}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-sm font-bold text-[#280B0F]">
                    {maskPiiText(t.subject, maskPii)}
                  </p>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE5DD]">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${sla.state === 'overdue' ? 100 : pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-[#61564D]">
                    {t.is_escalated && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#3B1319]">
                        <Layers className="h-3 w-3" /> Escalated
                      </span>
                    )}
                    {(t.duplicate_count ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#8D3A3C]">
                        <ShieldBan className="h-3 w-3" /> Dup Blocked
                      </span>
                    )}
                    {sla.state === 'overdue' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#8D3A3C]">
                        <AlertTriangle className="h-3 w-3" /> Overdue
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
