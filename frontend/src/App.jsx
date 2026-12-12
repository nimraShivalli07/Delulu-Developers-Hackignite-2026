import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  checkHealth,
  fetchSlaConfig,
  fetchStats,
  fetchTickets,
  ingestEmail,
  loadSampleInbox,
  patchTicket,
  updateSlaConfig,
  uploadEmailsFile,
} from './api'
import CompactListView from './components/CompactListView'
import FilterBar from './components/FilterBar'
import HeaderBar from './components/HeaderBar'
import KanbanBoard from './components/KanbanBoard'
import { PasteEmailModal, SlaSettingsModal, UploadFileModal } from './components/Modals'
import TicketDetailDrawer from './components/TicketDetailDrawer'

export default function App() {
  const [tickets, setTickets] = useState([])
  const [stats, setStats] = useState(null)
  const [slaConfig, setSlaConfig] = useState(null)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingSample, setLoadingSample] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)

  // Live 1-second timer tick for SLA countdowns
  const [fetchedAtMs, setFetchedAtMs] = useState(() => Date.now())
  const [nowMs, setNowMs] = useState(() => Date.now())

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedUrgency, setSelectedUrgency] = useState('All')
  const [viewMode, setViewMode] = useState('kanban')

  // Selected ticket ID for drawer (derived from live tickets array so updates stay in sync)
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
    return () => clearTimeout(timer)
  }, [toast])

  const refreshBoard = useCallback(async () => {
    try {
      const [, ticketsData, statsData, slaData] = await Promise.all([
        checkHealth(),
        fetchTickets(),
        fetchStats(),
        fetchSlaConfig(),
      ])
      setTickets(ticketsData)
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
    return () => clearInterval(pollTimer)
  }, [refreshBoard])

  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => clearInterval(tick)
  }, [])

  const elapsedSeconds = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000))

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  )

  const filteredTickets = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase()
    return tickets.filter((ticket) => {
      if (selectedCategory !== 'All' && ticket.category !== selectedCategory) {
        return false
      }
      if (selectedUrgency !== 'All' && ticket.urgency !== selectedUrgency) {
        return false
      }
      if (!needle) return true
      return (
        ticket.subject.toLowerCase().includes(needle) ||
        ticket.sender_email.toLowerCase().includes(needle) ||
        (ticket.sender_name || '').toLowerCase().includes(needle) ||
        (ticket.summary || '').toLowerCase().includes(needle) ||
        (ticket.order_or_account_id || '').toLowerCase().includes(needle)
      )
    })
  }, [tickets, searchQuery, selectedCategory, selectedUrgency])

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

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <HeaderBar
        connected={connected}
        stats={stats}
        loadingSample={loadingSample}
        onLoadSample={handleLoadSample}
        onOpenPaste={() => setPasteOpen(true)}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenSla={handleOpenSla}
      />

      <FilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        selectedUrgency={selectedUrgency}
        onUrgencyChange={setSelectedUrgency}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        totalFiltered={filteredTickets.length}
      />

      {loading ? (
        <div className="mx-auto max-w-[1600px] px-4 py-12 text-center text-sm text-slate-500 sm:px-6">
          Connecting to triage backend...
        </div>
      ) : viewMode === 'kanban' ? (
        <KanbanBoard
          tickets={filteredTickets}
          elapsedSeconds={elapsedSeconds}
          onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
          onAdvanceStatus={handleAdvanceStatus}
          updatingId={updatingId}
        />
      ) : (
        <CompactListView
          tickets={filteredTickets}
          elapsedSeconds={elapsedSeconds}
          onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
          onAdvanceStatus={handleAdvanceStatus}
          updatingId={updatingId}
        />
      )}

      <TicketDetailDrawer
        ticket={selectedTicket}
        elapsedSeconds={elapsedSeconds}
        onClose={() => setSelectedTicketId(null)}
        onPatchTicket={handlePatchTicket}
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex max-w-md items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl">
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
