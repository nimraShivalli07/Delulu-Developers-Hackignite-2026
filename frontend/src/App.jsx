import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react'
import {
  checkHealth,
  fetchBinTickets,
  fetchSlaConfig,
  fetchStats,
  fetchTickets,
  ingestEmail,
  loadSampleInbox,
  moveTicketToBin,
  patchTicket,
  restoreTicketFromBin,
  updateSlaConfig,
  uploadEmailsFile,
} from './api'
import CompactListView from './components/CompactListView'
import DashboardView from './components/DashboardView'
import FilterBar from './components/FilterBar'
import HeaderBar from './components/HeaderBar'
import KanbanBoard from './components/KanbanBoard'
import LoginScreen from './components/LoginScreen'
import { PasteEmailModal, SlaSettingsModal, UploadFileModal } from './components/Modals'
import QueueDeskView from './components/QueueDeskView'
import Sidebar from './components/Sidebar'
import TicketDetailDrawer from './components/TicketDetailDrawer'
import { exportTicketsCsv } from './utils'

export default function App() {
  const [tickets, setTickets] = useState([])
  const [binTickets, setBinTickets] = useState([])
  const [stats, setStats] = useState(null)
  const [slaConfig, setSlaConfig] = useState(null)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingSample, setLoadingSample] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('correspond_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('correspond_dark') === 'true')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    localStorage.setItem('correspond_dark', String(darkMode))
  }, [darkMode])

  // Live 1-second timer tick for SLA countdowns
  const [fetchedAtMs, setFetchedAtMs] = useState(() => Date.now())
  const [nowMs, setNowMs] = useState(() => Date.now())

  // Navigation & Security state
  const [activeSection, setActiveSection] = useState('board')
  const [maskPii, setMaskPii] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedUrgency, setSelectedUrgency] = useState('All')
  const [sortBy, setSortBy] = useState('least_time')
  const [duplicatesOnly, setDuplicatesOnly] = useState(false)
  const [viewMode, setViewMode] = useState('kanban')

  // Selected ticket ID for drawer
  const [selectedTicketId, setSelectedTicketId] = useState(null)

  // Modals
  const [pasteOpen, setPasteOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [slaOpen, setSlaOpen] = useState(false)

  // Toast feedback
  const [toast, setToast] = useState(null)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    const handleMoveToBin = async (ticketId) => {
    try {
      await moveTicketToBin(ticketId)
      setSelectedTicketId(null)
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to move ticket to Bin', 'error')
    }
  }

  const handleRestoreFromBin = async (ticketId) => {
    try {
      await restoreTicketFromBin(ticketId)
      await refreshBoard()
      showToast(`Ticket #${ticketId} restored from Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to restore ticket', 'error')
    }
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={(u) => {
          localStorage.setItem('correspond_user', JSON.stringify(u))
          setUser(u)
        }}
      />
    )
  }

  return () => clearTimeout(timer)
  }, [toast])

  const refreshBoard = useCallback(async () => {
    try {
      const [, ticketsData, binData, statsData, slaData] = await Promise.all([
        checkHealth(),
        fetchTickets(),
        fetchBinTickets(),
        fetchStats(),
        fetchSlaConfig(),
      ])
      setTickets(ticketsData)
      setBinTickets(binData)
      setStats(statsData)
      setSlaConfig(slaData)
      setConnected(true)
      const now = Date.now()
      setFetchedAtMs(now)
      setNowMs(now)
    } catch (err) {
      setConnected(false)
      console.error('Backend sync failed:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshBoard()
    const pollTimer = setInterval(async () => {
      try {
        await checkHealth()
        setConnected(true)
      } catch {
        setConnected(false)
      }
    }, 15000)
    const handleMoveToBin = async (ticketId) => {
    try {
      await moveTicketToBin(ticketId)
      setSelectedTicketId(null)
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to move ticket to Bin', 'error')
    }
  }

  const handleRestoreFromBin = async (ticketId) => {
    try {
      await restoreTicketFromBin(ticketId)
      await refreshBoard()
      showToast(`Ticket #${ticketId} restored from Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to restore ticket', 'error')
    }
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={(u) => {
          localStorage.setItem('correspond_user', JSON.stringify(u))
          setUser(u)
        }}
      />
    )
  }

  return () => clearInterval(pollTimer)
  }, [refreshBoard])

  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    const handleMoveToBin = async (ticketId) => {
    try {
      await moveTicketToBin(ticketId)
      setSelectedTicketId(null)
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to move ticket to Bin', 'error')
    }
  }

  const handleRestoreFromBin = async (ticketId) => {
    try {
      await restoreTicketFromBin(ticketId)
      await refreshBoard()
      showToast(`Ticket #${ticketId} restored from Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to restore ticket', 'error')
    }
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={(u) => {
          localStorage.setItem('correspond_user', JSON.stringify(u))
          setUser(u)
        }}
      />
    )
  }

  return () => clearInterval(tick)
  }, [])

  // Keyboard shortcuts: '/' focuses search, 'Escape' closes drawer or modals
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (e.key === '/' && !isTyping) {
        e.preventDefault()
        document.getElementById('board-search-input')?.focus()
      } else if (e.key === 'Escape') {
        setSelectedTicketId(null)
        setPasteOpen(false)
        setUploadOpen(false)
        setSlaOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const handleMoveToBin = async (ticketId) => {
    try {
      await moveTicketToBin(ticketId)
      setSelectedTicketId(null)
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to move ticket to Bin', 'error')
    }
  }

  const handleRestoreFromBin = async (ticketId) => {
    try {
      await restoreTicketFromBin(ticketId)
      await refreshBoard()
      showToast(`Ticket #${ticketId} restored from Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to restore ticket', 'error')
    }
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={(u) => {
          localStorage.setItem('correspond_user', JSON.stringify(u))
          setUser(u)
        }}
      />
    )
  }

  return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const elapsedSeconds = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000))

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  )

  const sectionCounts = useMemo(() => {
    return {
      all: tickets.length,
      urgent: tickets.filter((t) => t.status !== 'Resolved').length,
      refunds: tickets.filter((t) => t.category === 'Refund Request').length,
      inquiries: tickets.filter((t) => t.category === 'General Inquiry').length,
      recommendations: tickets.filter((t) => t.category === 'Recommendations').length,
      spam: tickets.filter((t) => t.category === 'Spam').length,
      bin: binTickets.length,
    }
  }, [tickets, binTickets])

  const filteredTickets = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase()
    const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 }
    const list = tickets.filter((ticket) => {
      if (activeSection === 'refunds' && ticket.category !== 'Refund Request') return false
      if (activeSection === 'inquiries' && ticket.category !== 'General Inquiry') return false
      if (activeSection === 'recommendations' && ticket.category !== 'Recommendations') return false
      if (activeSection === 'spam' && ticket.category !== 'Spam') return false
      if (activeSection === 'urgency' && ticket.status === 'Resolved') return false

      if (activeSection === 'board' && selectedCategory !== 'All' && ticket.category !== selectedCategory) {
        return false
      }
      if (selectedUrgency !== 'All' && ticket.urgency !== selectedUrgency) {
        return false
      }
      if (duplicatesOnly && (ticket.duplicate_count ?? 0) === 0) {
        return false
      }
      if (!needle) return true
      const handleMoveToBin = async (ticketId) => {
    try {
      await moveTicketToBin(ticketId)
      setSelectedTicketId(null)
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to move ticket to Bin', 'error')
    }
  }

  const handleRestoreFromBin = async (ticketId) => {
    try {
      await restoreTicketFromBin(ticketId)
      await refreshBoard()
      showToast(`Ticket #${ticketId} restored from Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to restore ticket', 'error')
    }
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={(u) => {
          localStorage.setItem('correspond_user', JSON.stringify(u))
          setUser(u)
        }}
      />
    )
  }

  return (
        ticket.subject.toLowerCase().includes(needle) ||
        ticket.sender_email.toLowerCase().includes(needle) ||
        (ticket.sender_name || '').toLowerCase().includes(needle) ||
        (ticket.summary || '').toLowerCase().includes(needle) ||
        (ticket.order_or_account_id || '').toLowerCase().includes(needle)
      )
    })

    return [...list].sort((a, b) => {
      const aRes = a.status === 'Resolved' ? 1 : 0
      const bRes = b.status === 'Resolved' ? 1 : 0
      if (aRes !== bRes) return aRes - bRes

      if (sortBy === 'least_time') {
        return a.remaining_sla_seconds - b.remaining_sla_seconds
      }
      if (sortBy === 'duplicates') {
        const dupDiff = (b.duplicate_count ?? 0) - (a.duplicate_count ?? 0)
        if (dupDiff !== 0) return dupDiff
        return a.remaining_sla_seconds - b.remaining_sla_seconds
      }
      if (sortBy === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
      const rDiff = (rank[a.urgency] ?? 9) - (rank[b.urgency] ?? 9)
      if (rDiff !== 0) return rDiff
      return a.remaining_sla_seconds - b.remaining_sla_seconds
    })
  }, [tickets, activeSection, searchQuery, selectedCategory, selectedUrgency, sortBy, duplicatesOnly])

  const handleLoadSample = async () => {
    setLoadingSample(true)
    try {
      const res = await loadSampleInbox()
      await refreshBoard()
      showToast(
        `Sample inbox processed: ${res.created_tickets} created, ${res.escalated_follow_ups} escalated, ${res.duplicates_prevented} duplicate(s) blocked.`
      )
    } catch (err) {
      showToast(err.message || 'Failed to load sample inbox', 'error')
    } finally {
      setLoadingSample(false)
    }
  }

  const handleIngestEmail = async (payload) => {
    const res = await ingestEmail(payload)
    await refreshBoard()
    if (res.action === 'duplicate_attached') {
      showToast(`Duplicate blocked and attached to Ticket #${res.ticket.id}`)
    } else if (res.action === 'follow_up_escalated') {
      showToast(`Follow-up matched Ticket #${res.ticket.id} & escalated to ${res.ticket.urgency}`)
    } else {
      showToast(`Created Ticket #${res.ticket.id} (${res.ticket.category} • ${res.ticket.urgency})`)
    }
  }

  const handleUploadFile = async (file) => {
    const res = await uploadEmailsFile(file)
    await refreshBoard()
    showToast(
      `Processed ${res.processed} email(s): ${res.created_tickets} created, ${res.escalated_follow_ups} escalated, ${res.duplicates_prevented} duplicate(s) blocked.`
    )
  }

  const handleAdvanceStatus = async (ticketId, nextStatus) => {
    setUpdatingId(ticketId)
    try {
      await patchTicket(ticketId, { status: nextStatus })
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to ${nextStatus}`)
    } catch (err) {
      showToast(err.message || 'Failed to update ticket status', 'error')
    } finally {
      setUpdatingId(null)
    }
  }

  const handlePatchTicket = async (ticketId, payload, successMsg) => {
    try {
      await patchTicket(ticketId, payload)
      await refreshBoard()
      if (successMsg) showToast(successMsg)
    } catch (err) {
      showToast(err.message || 'Failed to update ticket', 'error')
      throw err
    }
  }

  const handleSaveSla = async (payload) => {
    await updateSlaConfig(payload)
    await refreshBoard()
    showToast('SLA settings updated & open deadlines recalculated')
  }

  const handleOpenSla = async () => {
    try {
      const latest = await fetchSlaConfig()
      setSlaConfig(latest)
    } catch {
      // keep existing config if fetch fails
    }
    setSlaOpen(true)
  }

  const handleMoveToBin = async (ticketId) => {
    try {
      await moveTicketToBin(ticketId)
      setSelectedTicketId(null)
      await refreshBoard()
      showToast(`Ticket #${ticketId} moved to Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to move ticket to Bin', 'error')
    }
  }

  const handleRestoreFromBin = async (ticketId) => {
    try {
      await restoreTicketFromBin(ticketId)
      await refreshBoard()
      showToast(`Ticket #${ticketId} restored from Bin`)
    } catch (err) {
      showToast(err.message || 'Failed to restore ticket', 'error')
    }
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={(u) => {
          localStorage.setItem('correspond_user', JSON.stringify(u))
          setUser(u)
        }}
      />
    )
  }

  return (
    <div className="flex min-h-screen bg-[#F8F6F1] text-[#280B0F]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        counts={sectionCounts}
        connected={connected}
        maskPii={maskPii}
        onToggleMaskPii={() => setMaskPii((prev) => !prev)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        userEmail={user.email}
        onLogout={() => {
          localStorage.removeItem('correspond_user')
          setUser(null)
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col pb-10">
        <HeaderBar
          activeSection={activeSection}
          stats={stats}
          loadingSample={loadingSample}
          onLoadSample={handleLoadSample}
          onOpenPaste={() => setPasteOpen(true)}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenSla={handleOpenSla}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {(stats?.overdue ?? 0) > 0 && (
          <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-4 py-2 text-xs text-[#8D3A3C] sm:mx-6">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {stats.overdue} SLA Breach{stats.overdue > 1 ? 'es' : ''} Detected — immediate response recommended.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveSection('urgency')
                setSortBy('least_time')
              }}
              className="rounded-[5px] bg-[#8D3A3C] px-2.5 py-1 text-[11px] font-bold text-white transition hover:opacity-90"
            >
              View Overdue First
            </button>
          </div>
        )}

        {activeSection !== 'dashboard' && (
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            selectedUrgency={selectedUrgency}
            onUrgencyChange={setSelectedUrgency}
            sortBy={sortBy}
            onSortChange={setSortBy}
            duplicatesOnly={duplicatesOnly}
            onToggleDuplicatesOnly={() => setDuplicatesOnly((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            totalFiltered={filteredTickets.length}
            showCategoryPills={activeSection === 'board'}
            showViewToggle={activeSection === 'board'}
            onResetFilters={() => {
              setSearchQuery('')
              setSelectedCategory('All')
              setSelectedUrgency('All')
              setSortBy('least_time')
              setDuplicatesOnly(false)
            }}
            onExportCsv={() => {
              exportTicketsCsv(filteredTickets)
              showToast(`Exported ${filteredTickets.length} ticket(s) to CSV`)
            }}
          />
        )}

        {loading ? (
          <div className="px-6 py-12 text-center text-sm text-[#61564D]">
            Connecting to triage backend...
          </div>
        ) : activeSection === 'dashboard' ? (
          <DashboardView
            tickets={tickets}
            stats={stats}
            elapsedSeconds={elapsedSeconds}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
            onNavigateSection={setActiveSection}
          />
        ) : activeSection === 'bin' ? (
          <div className="space-y-3 px-4 py-4 sm:px-6">
            {binTickets.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[#C6B39A] bg-white p-10 text-center text-xs text-[#61564D]">
                Bin is empty. Deleted tickets appear here and can be restored anytime.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {binTickets.map((t) => (
                  <div key={t.id} className="rounded-[9px] border border-[#EAE5DD] bg-white p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#8D3A3C]">#{t.id} &bull; {t.category} &bull; {t.urgency}</span>
                      <button
                        type="button"
                        onClick={() => handleRestoreFromBin(t.id)}
                        className="rounded-[6px] bg-[#3B1319] px-3 py-1 text-xs font-semibold text-white hover:bg-[#52262B]"
                      >
                        Restore Ticket
                      </button>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-[#280B0F]">{t.subject}</h3>
                    <p className="mt-1 text-xs text-[#61564D]">{t.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeSection !== 'board' ? (
          <QueueDeskView
            section={activeSection}
            tickets={filteredTickets}
            elapsedSeconds={elapsedSeconds}
            maskPii={maskPii}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
            onAdvanceStatus={handleAdvanceStatus}
            updatingId={updatingId}
          />
        ) : viewMode === 'kanban' ? (
          <KanbanBoard
            tickets={filteredTickets}
            elapsedSeconds={elapsedSeconds}
            maskPii={maskPii}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
            onAdvanceStatus={handleAdvanceStatus}
            updatingId={updatingId}
          />
        ) : (
          <CompactListView
            tickets={filteredTickets}
            elapsedSeconds={elapsedSeconds}
            maskPii={maskPii}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
            onAdvanceStatus={handleAdvanceStatus}
            updatingId={updatingId}
          />
        )}
      </div>

      <TicketDetailDrawer
        ticket={selectedTicket}
        elapsedSeconds={elapsedSeconds}
        maskPii={maskPii}
        onClose={() => setSelectedTicketId(null)}
        onPatchTicket={handlePatchTicket}
        onMoveToBin={handleMoveToBin}
      />

      <PasteEmailModal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onSubmit={handleIngestEmail}
      />

      <UploadFileModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={handleUploadFile}
      />

      <SlaSettingsModal
        open={slaOpen}
        onClose={() => setSlaOpen(false)}
        initialConfig={slaConfig}
        onSave={handleSaveSla}
      />

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex max-w-md items-center gap-2.5 rounded-[8px] border border-[#C6B39A]/40 bg-[#3B1319] px-4 py-3 text-xs font-medium text-[#F8F1E9] shadow-lg">
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FFB4AB]" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C6B39A]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
