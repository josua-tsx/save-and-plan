import type { Platform } from '@shared/types'
import { Icon } from './Icon'
import type { LibraryFilter, StatusFilter } from './lib/library'
import { PLATFORM_LABELS } from './lib/format'

interface Props {
  filter: LibraryFilter
  platforms: Platform[]
  onQuery(query: string): void
  onStatus(status: StatusFilter): void
  /** Leaving it out hides the source menu, as a folder does. */
  onPlatform?(platform: Platform | null): void
}

/** The main process ignores longer queries. */
const MAX_QUERY = 500

const STATUSES: Record<StatusFilter, string> = {
  any: 'Any status',
  not_done: 'Not done',
  done: 'Done',
  planned: 'Planned',
  not_planned: 'Not planned'
}

export function SearchField({
  query,
  onQuery,
  onEnter,
  compact = false
}: {
  query: string
  onQuery(query: string): void
  onEnter?(): void
  compact?: boolean
}): React.JSX.Element {
  return (
    <label className={compact ? 'search search-compact' : 'search'}>
      <Icon name="magnifyingglass" size={compact ? 14 : 18} />
      <input
        className="search-field"
        type="search"
        aria-label="Search saves"
        placeholder="Describe what you remember…"
        spellCheck={false}
        maxLength={MAX_QUERY}
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') onQuery('')
          else if (event.key === 'Enter') onEnter?.()
        }}
      />
    </label>
  )
}

export function LibraryToolbar({
  filter,
  platforms,
  onQuery,
  onStatus,
  onPlatform
}: Props): React.JSX.Element {
  return (
    <div className="library-filters">
      <SearchField query={filter.query} onQuery={onQuery} />
      <select
        className="filter-menu"
        aria-label="Status"
        value={filter.status}
        onChange={(event) => onStatus(event.target.value as StatusFilter)}
      >
        {Object.entries(STATUSES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {onPlatform && (
        <select
          className="filter-menu"
          aria-label="Source"
          value={filter.platform ?? ''}
          onChange={(event) => onPlatform((event.target.value || null) as Platform | null)}
        >
          <option value="">All sources</option>
          {platforms.map((platform) => (
            <option key={platform} value={platform}>
              {PLATFORM_LABELS[platform]}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
