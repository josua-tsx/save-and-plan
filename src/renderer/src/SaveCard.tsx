import type { Save } from '@shared/types'
import {
  PLATFORM_LABELS,
  displayUrl,
  formatDuration,
  formatSaveDate,
  mediaUrl,
  photoOf
} from './lib/format'

interface CardProps {
  save: Save
  highlighted?: boolean
  selected?: boolean
  /** Shows the check circle that selects the card. */
  /** The selected saves, so right-clicking one of several acts on all of them. */
  menuIds?: string[]
  onToggleSelect?(): void
  /** Opens the save, or selects it when the library is selecting. */
  onCardClick(metaKey: boolean): void
  cardRef?: (element: HTMLButtonElement | null) => void
}

const PARTIAL_COPY: Partial<Record<Save['platform'], string>> = {
  instagram: 'Instagram needs a login to show posts. Add a screenshot to keep this one.'
}
const PARTIAL_DEFAULT = "Couldn't read this post. Your link and note are saved."

/** A grid tile. Retry sits beside the open button, since a button can't hold another button. */
export function SaveCard({
  save,
  highlighted = false,
  selected = false,
  menuIds,
  onToggleSelect,
  onCardClick,
  cardRef
}: CardProps): React.JSX.Element {
  const photo = photoOf(save)
  const processing = save.status === 'processing'
  const partial = save.status === 'partial'
  const tile = photo ? 'photo' : processing ? 'processing' : partial ? 'partial' : null
  const known = save.title ?? save.caption ?? save.summary
  const title = known ?? (processing ? null : save.url ? displayUrl(save.url) : 'Screenshot')
  const meta = [PLATFORM_LABELS[save.platform], save.author, formatSaveDate(save.createdAt)]
  if (partial) meta.push('Partial')
  if (highlighted) meta.push('Already saved')

  return (
    <article
      className={highlighted || selected ? 'card card-selected' : 'card'}
      onContextMenu={(event) => {
        event.preventDefault()
        void window.api.saves.cardMenu(save.id, menuIds)
      }}
    >
      <button
        ref={cardRef}
        type="button"
        className="card-open"
        onClick={(event) => onCardClick(event.metaKey)}
      >
        {tile === 'photo' && photo ? (
          <span className="card-photo card-photo-image">
            <img
              src={mediaUrl(photo)}
              alt=""
              onLoad={(event) => event.currentTarget.classList.add('card-img-loaded')}
            />
            {save.durationSeconds !== null && (
              <span className="card-badge tabular">{formatDuration(save.durationSeconds)}</span>
            )}
          </span>
        ) : tile === 'processing' ? (
          <span className="card-photo card-photo-processing" />
        ) : tile === 'partial' ? (
          <span className="card-photo card-photo-partial">
            {PARTIAL_COPY[save.platform] ?? PARTIAL_DEFAULT}
          </span>
        ) : save.note ? (
          <span className="card-photo card-photo-note">{save.note}</span>
        ) : (
          <span className="card-photo card-photo-empty">{PLATFORM_LABELS[save.platform]}</span>
        )}
        {title ? (
          <span className="card-title">{title}</span>
        ) : (
          <span className="card-title card-title-pending">Processing…</span>
        )}
        {tile && save.note && <span className="card-note">{save.note}</span>}
        <span className="card-meta tabular">{meta.filter(Boolean).join(' · ')}</span>
      </button>
      {onToggleSelect && (
        <button
          type="button"
          className="card-check"
          aria-label={`Select ${title ?? 'this save'}`}
          aria-pressed={selected}
          onClick={onToggleSelect}
        />
      )}
      {partial && (
        <button
          type="button"
          className="btn card-retry"
          onClick={() => void window.api.saves.retry(save.id)}
        >
          Retry
        </button>
      )}
    </article>
  )
}

const TILTS: Record<number, number[]> = { 1: [-4], 2: [-6, 6], 3: [-6, 0, 6] }

/** A source or one of the owner's folders, with its newest saves peeking out. */
export function FolderStack({
  name,
  saves,
  onOpen,
  onContextMenu
}: {
  name: string
  saves: Save[]
  onOpen(): void
  onContextMenu?(): void
}): React.JSX.Element {
  const peeking = saves.slice(0, 3)
  const tilts = TILTS[peeking.length]
  return (
    <button
      type="button"
      className="folder"
      onClick={onOpen}
      onContextMenu={
        onContextMenu &&
        ((event) => {
          event.preventDefault()
          onContextMenu()
        })
      }
    >
      <span className="folder-back" />
      {peeking.map((save, index) => {
        const photo = photoOf(save)
        return (
          <span
            key={save.id}
            className={photo ? 'folder-card folder-card-photo' : 'folder-card'}
            style={
              {
                '--tilt': `${tilts[index]}deg`,
                '--shift': `${(index - (peeking.length - 1) / 2) * 22}px`
              } as React.CSSProperties
            }
          >
            {photo ? (
              <img src={mediaUrl(photo)} alt="" />
            ) : (
              save.note || (save.url ? displayUrl(save.url) : '')
            )}
          </span>
        )
      })}
      <span className="folder-front">
        <span className="folder-name">{name}</span>
        <span className="folder-meta tabular">
          {saves.length} {saves.length === 1 ? 'save' : 'saves'}
        </span>
      </span>
    </button>
  )
}
