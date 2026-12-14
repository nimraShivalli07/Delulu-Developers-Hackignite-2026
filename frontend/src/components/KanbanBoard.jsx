import { useState } from 'react'
import { KANBAN_COLUMNS } from '../utils'
import TicketCard from './TicketCard'

const COLUMN_ACCENTS = {
  New: 'bg-[#7B694E]',
  'Draft Ready': 'bg-[#B77A42]',
  'Ticket Created': 'bg-[#3B1319]',
  Resolved: 'bg-[#60765B]',
}

export default function KanbanBoard({
  tickets,
  elapsedSeconds,
  maskPii,
  highlightResolved,
  onSelectTicket,
  onAdvanceStatus,
  updatingId,
}) {
  const [mobileStage, setMobileStage] = useState('All')

  return (
    <div className="flex-1 px-3 py-3 md:min-h-0 md:overflow-hidden sm:px-6 sm:py-4">
      {/* Mobile-only stage selector pills (hidden on tablet/desktop) */}
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 md:hidden">
        {['All', ...KANBAN_COLUMNS].map((col) => {
          const count =
            col === 'All' ? tickets.length : tickets.filter((t) => t.status === col).length
          const active = mobileStage === col
          return (
            <button
              key={col}
              type="button"
              onClick={() => setMobileStage(col)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                active
                  ? 'border-[#3B1319] bg-[#3B1319] text-white'
                  : 'glass-kpi border-[#EAE5DD]/80 text-[#3B1319]'
              }`}
            >
              <span>{col}</span>
              <span className="opacity-75 tabular-nums">({count})</span>
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:h-full md:min-h-0 md:grid-cols-2 xl:grid-cols-4">
        {KANBAN_COLUMNS.map((column) => {
          const columnTickets = tickets.filter((t) => t.status === column)
          const isResolvedHighlighted = column === 'Resolved' && highlightResolved
          const hideOnMobile = mobileStage !== 'All' && mobileStage !== column
          return (
            <section
              key={column}
              id={`kanban-col-${column.toLowerCase().replace(/\s+/g, '-')}`}
              onDragOver={(e) => {
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
              }}
              onDrop={(e) => {
                e.preventDefault()
                const draggedId = Number(e.dataTransfer.getData('text/plain'))
                if (!draggedId) return
                const draggedTicket = tickets.find((t) => t.id === draggedId)
                if (draggedTicket && draggedTicket.status !== column) {
                  onAdvanceStatus(draggedId, column)
                }
              }}
              className={`${hideOnMobile ? 'hidden md:flex' : 'flex'} max-h-[460px] flex-col rounded-[10px] border p-3 transition md:h-full md:max-h-none md:min-h-0 ${
                isResolvedHighlighted
                  ? 'glass-kanban-col-resolved border-[#60765B]/75 ring-2 ring-[#60765B]/45'
                  : 'glass-kanban-col border-[#EAE5DD]/70'
              }`}
            >
              <div className="mb-3 flex shrink-0 items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      COLUMN_ACCENTS[column] || 'bg-[#7B694E]'
                    }`}
                  />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#280B0F]">
                    {column}
                  </h2>
                </div>
                <span className="glass-pill inline-flex min-w-[24px] items-center justify-center rounded-full border border-[#EAE5DD]/80 bg-white/75 px-2 py-0.5 text-xs font-bold tabular-nums text-[#3B1319] backdrop-blur-sm">
                  {columnTickets.length}
                </span>
              </div>

              <div className="flex flex-1 min-h-0 flex-col gap-4 overflow-y-auto pr-0.5">
                {columnTickets.length === 0 ? (
                  <div className="glass-empty-box flex flex-1 items-center justify-center rounded-[8px] border border-dashed border-[#C6B39A]/70 p-6 text-center text-xs font-medium text-[#61564D]">
                    No tickets in {column}
                  </div>
                ) : (
                  columnTickets.map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      elapsedSeconds={elapsedSeconds}
                      maskPii={maskPii}
                      onSelect={onSelectTicket}
                      onAdvanceStatus={onAdvanceStatus}
                      updatingId={updatingId}
                    />
                  ))
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
