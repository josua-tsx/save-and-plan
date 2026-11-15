import type { TodayItem } from '@shared/types'
import { mediaUrl, photoOf } from './lib/format'
import { formatMinutes, rolledTag, saveName } from './lib/planCopy'

interface Props {
  item: TodayItem
  /** Opens the native card menu. Shelf cards have none. */
  onMenu?(): void
}

export function WeekCard({ item, onMenu }: Props): React.JSX.Element {
  const photo = photoOf(item.save)
  const tag = item.done ? null : rolledTag(item.rolledFrom)
  return (
    <div
      className={item.done ? 'week-card week-card-done' : 'week-card'}
      onContextMenu={
        onMenu
          ? (event) => {
              event.preventDefault()
              onMenu()
            }
          : undefined
      }
    >
      {photo ? (
        <img className="week-card-photo" src={mediaUrl(photo)} alt="" draggable={false} />
      ) : (
        <span className="week-card-photo" />
      )}
      <span className="week-card-title">{saveName(item.save)}</span>
      <span className="week-card-meta tabular">
        {formatMinutes(item.minutes, item.guessed)}
        {tag && <span className="today-tag">{tag}</span>}
      </span>
      {onMenu && (
        <button
          type="button"
          className="week-card-more"
          aria-label="More"
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onClick={onMenu}
        >
          <svg viewBox="0 0 16 16" aria-hidden>
            <circle cx="3.5" cy="8" r="1.25" />
            <circle cx="8" cy="8" r="1.25" />
            <circle cx="12.5" cy="8" r="1.25" />
          </svg>
        </button>
      )}
    </div>
  )
}
