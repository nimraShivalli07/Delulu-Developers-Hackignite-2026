import { ArrowUpDown, LayoutGrid, List, RotateCcw, Search, X } from 'lucide-react'
import { CATEGORIES, URGENCIES } from '../utils'

const KPI_LABELS = {
  critical_high: 'Critical / High',
  escalated: 'Escalated',
  overdue: 'Overdue SLAs',
  duplicates: 'Duplicates Only',
  resolved: 'Resolved',
}

export default function FilterBar({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedUrgency,
  onUrgencyChange,
  sortBy,
  onSortChange,
  duplicatesOnly,
  onToggleDuplicatesOnly,
  activeKpi,
  onClearKpi,
  viewMode,
  onViewModeChange,
  totalFiltered,
  showCategoryPills,
  showViewToggle,
  onResetFilters,
}) {
  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedCategory !== 'All' ||
    selectedUrgency !== 'All' ||
    sortBy !== 'least_time' ||
    duplicatesOnly ||
    (activeKpi && activeKpi !== 'total')

  return (
    <div className="shrink-0 px-4 pt-3 sm:px-6">
      <div className="glass-bar flex min-h-[44px] flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#EAE5DD]/75 px-3 py-1.5">
        {/* Left: Search Input + Inline Active Filter Chips */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7B694E]" />
            <input
              id="board-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search sender, order ID, subject... (/)"
              className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-1.5 pr-7 pl-8 text-xs text-[#280B0F] placeholder:text-[#766D62] focus:border-[#3B1319] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#766D62] hover:text-[#280B0F]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Inline Dismissible Chips for Active Filters */}
          {activeKpi && activeKpi !== 'total' && KPI_LABELS[activeKpi] && (
            <button
              type="button"
              onClick={onClearKpi}
              className="inline-flex items-center gap-1 rounded-full border border-[#3B1319]/25 bg-[#F2EDE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B1319] hover:bg-[#EDE7DE]"
            >
              <span>{KPI_LABELS[activeKpi]}</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => onCategoryChange('All')}
              className="inline-flex items-center gap-1 rounded-full border border-[#3B1319]/25 bg-[#F2EDE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B1319] hover:bg-[#EDE7DE]"
            >
              <span>{selectedCategory}</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {selectedUrgency !== 'All' && (
            <button
              type="button"
              onClick={() => onUrgencyChange('All')}
              className="inline-flex items-center gap-1 rounded-full border border-[#3B1319]/25 bg-[#F2EDE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B1319] hover:bg-[#EDE7DE]"
            >
              <span>{selectedUrgency}</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {hasActiveFilters && (
            <>
              <span className="text-[11px] font-semibold text-[#61564D]">
                Showing {totalFiltered}
              </span>
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8D3A3C] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </>
          )}
        </div>

        {/* Right: Single-Row Sort, Category, Urgency, Duplicates Only, View Toggle */}
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2">
          {showCategoryPills && (
            <select
              aria-label="Category filter"
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2 py-1 text-xs font-semibold text-[#280B0F] focus:border-[#3B1319] focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'Category: All' : cat}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2 py-1">
            <ArrowUpDown className="h-3 w-3 text-[#7B694E]" />
            <select
              aria-label="Sort tickets"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#280B0F] focus:outline-none"
            >
              <option value="least_time">Least SLA Time</option>
              <option value="priority">Urgency + Timer</option>
              <option value="duplicates">Duplicates First</option>
              <option value="newest">Newest First</option>
            </select>
          </div>

          <select
            aria-label="Urgency filter"
            value={selectedUrgency}
            onChange={(e) => onUrgencyChange(e.target.value)}
            className="rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2 py-1 text-xs font-semibold text-[#280B0F] focus:border-[#3B1319] focus:outline-none"
          >
            {URGENCIES.map((urg) => (
              <option key={urg} value={urg}>
                {urg === 'All' ? 'Urgency: All' : urg}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleDuplicatesOnly}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              duplicatesOnly
                ? 'bg-[#8D3A3C] text-white'
                : 'border border-[#EAE5DD] bg-[#FAF9F6] text-[#61564D] hover:bg-[#F2EDE6] hover:text-[#280B0F]'
            }`}
          >
            Duplicates Only
          </button>

          {showViewToggle && (
            <div className="inline-flex rounded-[6px] border border-[#EAE5DD] bg-[#F2EDE6] p-0.5">
              <button
                type="button"
                onClick={() => onViewModeChange('kanban')}
                className={`inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-semibold transition ${
                  viewMode === 'kanban'
                    ? 'bg-[#3B1319] text-white'
                    : 'text-[#61564D] hover:text-[#280B0F]'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Kanban
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('list')}
                className={`inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-[#3B1319] text-white'
                    : 'text-[#61564D] hover:text-[#280B0F]'
                }`}
              >
                <List className="h-3 w-3" />
                List
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
