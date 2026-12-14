import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  checkHealth,
  disconnectAndPurge,
  fetchBinTickets,
  fetchCurrentUser,
  fetchSlaConfig,
  fetchStats,
  fetchTickets,
  ingestEmail,
  loadSampleInbox,
  logoutSession,
  moveTicketToBin,
  patchTicket,
  restoreTicketFromBin,
  sendTicketReply,
  supabaseLogin,
  syncInboxNow,
  updateSlaConfig,
  uploadEmailsFile,
} from './api'
import { getSupabaseRuntime, signOutSupabase } from './supabaseClient'
import ChatbotWidget from './components/ChatbotWidget'
import CompactListView from './components/CompactListView'
import DashboardView from './components/DashboardView'
import FilterBar from './components/FilterBar'
import HeaderBar from './components/HeaderBar'
import KanbanBoard from './components/KanbanBoard'
import LiquidBackground from './components/LiquidBackground'
import LoginScreen from './components/LoginScreen'
import {
  ComposeEmailModal,
  ConnectMailboxModal,
  PasteEmailModal,
  SlaSettingsModal,
  UploadFileModal,
} from './components/Modals'
import QueueDeskView from './components/QueueDeskView'
import Sidebar from './components/Sidebar'
import TicketDetailDrawer from './components/TicketDetailDrawer'
import WelcomeSplash from './components/WelcomeSplash'
import { exportTicketsCsv } from './utils'

export default function App() {
  const [tickets, setTickets] = useState([])
  const [binTickets, setBinTickets] = useState([])
  const [stats, setStats] = useState(null)
  const [slaConfig, setSlaConfig] = useState(null)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingSample, setLoadingSample] = useState(false)
  const [syncingInbox, setSyncingInbox] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)

  const [user, setUser] = useState(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [showWelcome, setShowWelcome] = useState(true)
  const handleWelcomeComplete = useCallback(() => setShowWelcome(false), [])
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('correspond_dark') === 'true')
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('correspond_font_size') || 'md')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    localStorage.setItem('correspond_dark', String(darkMode))
  }, [darkMode])

  useEffect(() => {
    const px = fontSize === 'sm' ? '14px' : fontSize === 'lg' ? '18px' : '16px'
    document.documentElement.style.fontSize = px
    localStorage.setItem('correspond_font_size', fontSize)
  }, [fontSize])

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
  const [activeKpi, setActiveKpi] = useState('total')
  const [highlightResolved, setHighlightResolved] = useState(false)
  const [viewMode, setViewMode] = useState('kanban')

  // Selected ticket ID for drawer
  const [selectedTicketId, setSelectedTicketId] = useState(null)

  // Modals
  const [connectOpen, setConnectOpen] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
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
      if (err.status === 401) {
        setUser(null)
      } else {
        setConnected(false)
      }
      console.error('Backend sync failed:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Authenticate from HttpOnly cookie or exchange returning Supabase session
  useEffect(() => {
    localStorage.removeItem('correspond_user')

    const bootstrapAuth = async () => {
      try {
        const u = await fetchCurrentUser()
        setUser(u)
        setConnected(true)
        await refreshBoard()
        return
      } catch {
        // Fallback: check if returning from a Supabase magic link / OAuth redirect
        try {
          const rt = await getSupabaseRuntime()
          if (rt.configured && rt.client) {
            const { data } = await rt.client.auth.getSession()
            const accessToken = data?.session?.access_token
            if (accessToken) {
              const u = await supabaseLogin(accessToken)
              setUser(u)
              setConnected(true)
              await refreshBoard()
              return
            }
          }
        } catch {
          // ignore unverified Supabase state
        }
        setUser(null)
      } finally {
        setAuthChecking(false)
      }
    }

    bootstrapAuth()
  }, [refreshBoard])

  useEffect(() => {
    if (!user) return
    const pollTimer = setInterval(async () => {
      try {
        await checkHealth()
        setConnected(true)
        if ((user.connected_accounts || []).length > 0) {
          await syncInboxNow(25)
          await refreshBoard()
        }
      } catch {
        setConnected(false)
      }
    }, 60000)
    return () => clearInterval(pollTimer)
  }, [user, refreshBoard])

  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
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
        setConnectOpen(false)
        setPasteOpen(false)
        setUploadOpen(false)
        setSlaOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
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

      if (activeKpi === 'critical_high' && ticket.urgency !== 'Critical' && ticket.urgency !== 'High') {
        return false
      }
      if (activeKpi === 'escalated' && !ticket.is_escalated) {
        return false
      }
      if (
        activeKpi === 'overdue' &&
        (ticket.status === 'Resolved' || ticket.remaining_sla_seconds - elapsedSeconds >= 0)
      ) {
        return false
      }
      if (activeKpi === 'resolved' && ticket.status !== 'Resolved') {
        return false
      }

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
  }, [tickets, activeSection, activeKpi, elapsedSeconds, searchQuery, selectedCategory, selectedUrgency, sortBy, duplicatesOnly])

  const resetAllFilters = useCallback(() => {
    setSearchQuery('')
    setSelectedCategory('All')
    setSelectedUrgency('All')
    setSortBy('least_time')
    setDuplicatesOnly(false)
    setActiveKpi('total')
    setHighlightResolved(false)
  }, [])

  const handleSelectKpi = useCallback(
    (kpiKey) => {
      // Toggle off if already active (except 'total')
      if (kpiKey === 'total' || (kpiKey !== 'total' && activeKpi === kpiKey)) {
        resetAllFilters()
        setActiveSection('board')
        return
      }

      setSearchQuery('')
      setSelectedCategory('All')
      setSelectedUrgency('All')
      setDuplicatesOnly(false)
      setHighlightResolved(false)
      setActiveKpi(kpiKey)
      setActiveSection('board')

      if (kpiKey === 'overdue') {
        setSortBy('least_time')
      } else if (kpiKey === 'duplicates') {
        setDuplicatesOnly(true)
      } else if (kpiKey === 'resolved') {
        setHighlightResolved(true)
        setTimeout(() => {
          document.getElementById('kanban-col-resolved')?.scrollIntoView({
            behavior: 'smooth',
            inline: 'center',
            block: 'nearest',
          })
        }, 60)
        setTimeout(() => setHighlightResolved(false), 2000)
      }
    },
    [activeKpi, resetAllFilters]
  )

  const handleSyncInboxNow = async () => {
    setSyncingInbox(true)
    try {
      const res = await syncInboxNow(25)
      await refreshBoard()
      showToast(
        `Synced ${res.processed} inbox email(s): ${res.created_tickets} new ticket(s), ${res.escalated_follow_ups} escalated, ${res.duplicates_prevented} duplicate(s) blocked.`
      )
    } catch (err) {
      if (err.status === 401) {
        showToast(err.message || 'Session expired — please reconnect your email.', 'error')
        setConnectOpen(true)
      } else {
        showToast(err.message || 'Could not sync inbox', 'error')
      }
    } finally {
      setSyncingInbox(false)
    }
  }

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

  const handleSendReply = async (ticketId, payload) => {
    try {
      const res = await sendTicketReply(ticketId, payload)
      await refreshBoard()
      if (res.delivery_mode === 'smtp_sent') {
        showToast(
          payload.resolve_ticket
            ? `Email reply sent to ${res.ticket.sender_email} & ticket resolved!`
            : `Email reply sent to ${res.ticket.sender_email}!`
        )
      } else {
        showToast(
          payload.resolve_ticket
            ? 'Reply saved to thread & ticket resolved (connect an email account to send real outbound emails).'
            : 'Reply saved to thread (connect an email account to send real outbound emails).'
        )
      }
    } catch (err) {
      showToast(err.message || 'Failed to send reply', 'error')
      throw err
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

  const handleDisconnectPurge = async () => {
    try {
      const res = await disconnectAndPurge()
      setUser(null)
      setTickets([])
      setBinTickets([])
      setStats(null)
      showToast(
        `Disconnected & purged ${res.purged_tickets} ticket(s) and revoked ${res.revoked_tokens} token(s).`
      )
    } catch (err) {
      showToast(err.message || 'Failed to purge data', 'error')
    }
  }

  return (
    <div className="relative h-screen w-full overflow-hidden text-[#280B0F]">
      <LiquidBackground />
      {showWelcome && <WelcomeSplash onComplete={handleWelcomeComplete} />}

      {authChecking ? (
        <div className="relative z-10 flex h-full w-full items-center justify-center bg-transparent text-xs font-semibold text-[#61564D]">
          Verifying secure session...
        </div>
      ) : !user ? (
        <div className="relative z-10 h-full w-full overflow-hidden">
          <LoginScreen
            onLogin={async (u, loginToast) => {
              setUser(u)
              await refreshBoard()
              if (loginToast) showToast(loginToast)
            }}
          />
        </div>
      ) : (
        <div className="relative z-10 flex h-full w-full overflow-hidden bg-transparent">
          <Sidebar
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            counts={sectionCounts}
            connected={connected}
            maskPii={maskPii}
            onToggleMaskPii={() => setMaskPii((prev) => !prev)}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            fontSize={fontSize}
            onChangeFontSize={setFontSize}
            userEmail={user.email}
            onLogout={async () => {
              try {
                await logoutSession()
              } catch {
                // ignore
              }
              await signOutSupabase()
              setUser(null)
              setTickets([])
              setBinTickets([])
            }}
            onDisconnectPurge={handleDisconnectPurge}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />

          <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto md:overflow-hidden">
        <HeaderBar
          activeSection={activeSection}
          activeKpi={activeKpi}
          onSelectKpi={handleSelectKpi}
          stats={stats}
          loadingSample={loadingSample}
          syncingInbox={syncingInbox}
          onSyncInboxNow={handleSyncInboxNow}
          onLoadSample={handleLoadSample}
          onOpenConnectMailbox={() => setConnectOpen(true)}
          onOpenCompose={() => setComposeOpen(true)}
          onOpenPaste={() => setPasteOpen(true)}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenSla={handleOpenSla}
          onExportCsv={() => {
            exportTicketsCsv(filteredTickets)
            showToast(`Exported ${filteredTickets.length} ticket(s) to CSV`)
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {activeSection !== 'dashboard' && activeSection !== 'bin' && (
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
            onToggleDuplicatesOnly={() => {
              setDuplicatesOnly((prev) => {
                const next = !prev
                setActiveKpi(next ? 'duplicates' : 'total')
                return next
              })
            }}
            activeKpi={activeKpi}
            onClearKpi={() => handleSelectKpi('total')}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            totalFiltered={filteredTickets.length}
            showCategoryPills={activeSection === 'board'}
            showViewToggle={activeSection === 'board'}
            onResetFilters={resetAllFilters}
          />
        )}

        {loading ? (
          <div className="flex-1 overflow-y-auto px-6 py-12 text-center text-sm text-[#61564D]">
            Connecting to triage backend...
          </div>
        ) : activeSection === 'dashboard' ? (
          <div className="md:flex-1 md:min-h-0 md:overflow-y-auto">
            <DashboardView
              tickets={tickets}
              stats={stats}
              elapsedSeconds={elapsedSeconds}
              maskPii={maskPii}
              onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
              onNavigateSection={setActiveSection}
              onFilterUrgency={(urg) => {
                setSelectedUrgency(urg)
                setActiveKpi('total')
                setActiveSection('board')
              }}
            />
          </div>
        ) : activeSection === 'bin' ? (
          <div className="space-y-3 px-4 py-4 sm:px-6 md:flex-1 md:min-h-0 md:overflow-y-auto">
            {binTickets.length === 0 ? (
              <div className="glass-empty-box rounded-[10px] border border-dashed border-[#C6B39A]/70 p-10 text-center text-xs text-[#61564D]">
                Bin is empty. Deleted tickets appear here and can be restored anytime.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {binTickets.map((t) => (
                  <div key={t.id} className="glass-kanban-card rounded-[9px] border border-[#EAE5DD]/80 p-4 shadow-xs">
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
          <div className="md:flex-1 md:min-h-0 md:overflow-y-auto">
            <QueueDeskView
              section={activeSection}
              tickets={filteredTickets}
              elapsedSeconds={elapsedSeconds}
              maskPii={maskPii}
              onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
              onAdvanceStatus={handleAdvanceStatus}
              updatingId={updatingId}
            />
          </div>
        ) : viewMode === 'kanban' ? (
          <KanbanBoard
            tickets={filteredTickets}
            elapsedSeconds={elapsedSeconds}
            maskPii={maskPii}
            highlightResolved={highlightResolved}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
            onAdvanceStatus={handleAdvanceStatus}
            updatingId={updatingId}
          />
        ) : (
          <div className="md:flex-1 md:min-h-0 md:overflow-y-auto">
            <CompactListView
              tickets={filteredTickets}
              elapsedSeconds={elapsedSeconds}
              maskPii={maskPii}
              onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
              onAdvanceStatus={handleAdvanceStatus}
              updatingId={updatingId}
            />
          </div>
        )}
      </div>

      <TicketDetailDrawer
        ticket={selectedTicket}
        elapsedSeconds={elapsedSeconds}
        maskPii={maskPii}
        onClose={() => setSelectedTicketId(null)}
        onPatchTicket={handlePatchTicket}
        onSendReply={handleSendReply}
        onMoveToBin={handleMoveToBin}
      />

      <ConnectMailboxModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        defaultEmail={user.email}
        connectedAccounts={user.connected_accounts || []}
        onSynced={async (res, syncedEmail) => {
          await refreshBoard()
          showToast(
            `Synced ${res.processed} real email(s) from ${syncedEmail}: ${res.created_tickets} created, ${res.escalated_follow_ups} escalated, ${res.duplicates_prevented} duplicate(s) blocked.`
          )
        }}
      />

      <ComposeEmailModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSent={(res) => showToast(`Email sent to ${res.to_email}!`)}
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

      <ChatbotWidget
        onNavigateSection={setActiveSection}
        onSelectKpi={handleSelectKpi}
        onOpenTicket={(id) => setSelectedTicketId(id)}
      />

      {toast && (
        <div className="fixed bottom-18 right-5 z-50 flex max-w-md items-center gap-2.5 rounded-[8px] border border-[#C6B39A]/40 bg-[#3B1319] px-4 py-3 text-xs font-medium text-[#F8F1E9] shadow-lg">
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FFB4AB]" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C6B39A]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
        </div>
      )}
    </div>
  )
}
