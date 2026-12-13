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
  return (
    <div className="flex-1 min-h-0 overflow-hidden px-4 py-4 sm:px-6">
      <div className="grid h-full min-h-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {KANBAN_COLUMNS.map((column) => {
          const columnTickets = tickets.filter((t) => t.status === column)
          const isResolvedHighlighted = column === 'Resolved' && highlightResolved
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
              className={`flex h-full min-h-0 flex-col rounded-[10px] border p-3 transition ${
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
