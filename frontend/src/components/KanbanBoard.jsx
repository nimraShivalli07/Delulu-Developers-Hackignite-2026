import { KANBAN_COLUMNS } from '../utils'
import TicketCard from './TicketCard'

const COLUMN_ACCENTS = {
  New: 'bg-slate-400',
  'Draft Ready': 'bg-indigo-500',
  'Ticket Created': 'bg-amber-500',
  Resolved: 'bg-emerald-500',
}

export default function KanbanBoard({
  tickets,
  elapsedSeconds,
  onSelectTicket,
  onAdvanceStatus,
  updatingId,
}) {
  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {KANBAN_COLUMNS.map((column) => {
          const columnTickets = tickets.filter((t) => t.status === column)
          return (
            <section
              key={column}
              className="flex min-h-[540px] flex-col rounded-2xl border border-slate-200 bg-slate-100/75 p-3"
            >
              {/* Column Header */}
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      COLUMN_ACCENTS[column] || 'bg-slate-400'
                    }`}
                  />
                  <h2 className="text-sm font-bold text-slate-800">{column}</h2>
                </div>
                <span className="inline-flex min-w-[24px] items-center justify-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-slate-700">
                  {columnTickets.length}
                </span>
              </div>

              {/* Cards */}
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
                {columnTickets.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-xs font-medium text-slate-400">
                    No tickets in {column}
                  </div>
                ) : (
                  columnTickets.map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      elapsedSeconds={elapsedSeconds}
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
