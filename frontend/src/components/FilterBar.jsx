import { ArrowUpDown, Download, LayoutGrid, List, RotateCcw, Search, X } from 'lucide-react'
import { CATEGORIES, URGENCIES } from '../utils'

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
  viewMode,
  onViewModeChange,
  totalFiltered,
  showCategoryPills,
  showViewToggle,
  onResetFilters,
  onExportCsv,
}) {
  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedCategory !== 'All' ||
    selectedUrgency !== 'All' ||
    sortBy !== 'least_time' ||
    duplicatesOnly ||
    (activeKpi && activeKpi !== 'total')

  return (
    <div className="shrink-0 px-4 pt-4 sm:px-6">
      <div className="space-y-3 rounded-[9px] border border-[#C6B39A]/60 bg-white p-3.5">
        {/* Row 1: Search + Visible Sort & Urgency Controls */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
            <input
              id="board-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search sender, order ID, or subject... (press /)"
              className="w-full rounded-[6px] border border-[#C6B39A]/70 bg-[#FAF9F6] py-2 pr-8 pl-9 text-xs font-medium text-[#280B0F] placeholder:text-[#766D62] focus:border-[#3B1319] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#766D62] hover:text-[#280B0F]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Visible Sort Control */}
            <div className="flex items-center gap-1.5 rounded-[6px] border border-[#C6B39A]/70 bg-[#F2EDE6] px-2.5 py-1.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#3B1319]" />
              <label htmlFor="sort-select" className="text-xs font-bold text-[#3B1319]">
                Sort:
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#280B0F] focus:outline-none"
              >
                <option value="least_time">Least SLA Time First</option>
                <option value="priority">Urgency + Least SLA Time</option>
                <option value="duplicates">Duplicates Blocked First</option>
                <option value="newest">Newest First</option>
              </select>
            </div>

            {/* Visible Urgency Filter */}
            <div className="flex items-center gap-1.5 rounded-[6px] border border-[#C6B39A]/70 bg-[#F2EDE6] px-2.5 py-1.5">
              <label htmlFor="urgency-filter" className="text-xs font-bold text-[#3B1319]">
                Urgency:
              </label>
              <select
                id="urgency-filter"
                value={selectedUrgency}
                onChange={(e) => onUrgencyChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#280B0F] focus:outline-none"
              >
                {URGENCIES.map((urg) => (
                  <option key={urg} value={urg}>
                    {urg}
                  </option>
                ))}
              </select>
            </div>

            {showViewToggle && (
              <div className="inline-flex rounded-[6px] border border-[#C6B39A]/70 bg-[#F2EDE6] p-0.5">
                <button
                  type="button"
                  onClick={() => onViewModeChange('kanban')}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-semibold transition ${
                    viewMode === 'kanban'
                      ? 'bg-[#3B1319] text-white'
                      : 'text-[#61564D] hover:text-[#280B0F]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Kanban
                </button>
                <button
                  type="button"
                  onClick={() => onViewModeChange('list')}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-semibold transition ${
                    viewMode === 'list'
                      ? 'bg-[#3B1319] text-white'
                      : 'text-[#61564D] hover:text-[#280B0F]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  List
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Category Pills + Count + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE5DD] pt-2.5">
          {showCategoryPills ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#7B694E]">
                Filter:
              </span>
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => onCategoryChange(category)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#3B1319] text-white'
                        : 'border border-[#EAE5DD] bg-[#FAF9F6] text-[#61564D] hover:bg-[#F2EDE6] hover:text-[#280B0F]'
                    }`}
                  >
                    {category}
                  </button>
                )
              })}
            </div>
          ) : (
            <span className="text-xs font-semibold text-[#7B694E]">
              Queue-specific filter active
            </span>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleDuplicatesOnly}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                duplicatesOnly
                  ? 'bg-[#8D3A3C] text-white'
                  : 'border border-[#EAE5DD] bg-[#FAF9F6] text-[#61564D] hover:bg-[#F2EDE6] hover:text-[#280B0F]'
              }`}
            >
              Duplicates Only
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8D3A3C] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset filters
              </button>
            )}
            <span className="rounded-full bg-[#F2EDE6] px-2.5 py-0.5 text-xs font-semibold text-[#3B1319]">
              Showing {totalFiltered} tickets
            </span>
            {onExportCsv && (
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6]"
              >
                <Download className="h-3.5 w-3.5 text-[#7B694E]" />
                Export CSV
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
