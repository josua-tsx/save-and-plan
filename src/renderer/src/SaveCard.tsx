import type { Save } from '@shared/types'
import { PLATFORM_LABELS, displayUrl, formatSaveDate, type Source } from './lib/format'

interface CardProps {
  save: Save
  highlighted?: boolean
  cardRef?: (element: HTMLButtonElement | null) => void
}

/** A grid tile. Until Phase 2 fetches thumbnails, every save uses the note-only variant. */
export function SaveCard({ save, highlighted = false, cardRef }: CardProps): React.JSX.Element {
  const link = save.url ? displayUrl(save.url) : 'Screenshot'
  const meta = [PLATFORM_LABELS[save.platform], formatSaveDate(save.createdAt)]
  if (highlighted) meta.push('Already saved')
  return (
    <button
      ref={cardRef}
      type="button"
      className={highlighted ? 'card card-selected' : 'card'}
      onClick={() => void window.api.saves.openOriginal(save.id)}
    >
      {save.note ? (
        <span className="card-photo card-photo-note">{save.note}</span>
      ) : (
        <span className="card-photo card-photo-empty">{PLATFORM_LABELS[save.platform]}</span>
      )}
      <span className="card-title">{save.title ?? link}</span>
      <span className="card-meta tabular">{meta.join(' · ')}</span>
    </button>
  )
}

const TILTS: Record<number, number[]> = { 1: [-4], 2: [-6, 6], 3: [-6, 0, 6] }

export function SourceFolder({
  source,
  onOpen
}: {
  source: Source
  onOpen(): void
}): React.JSX.Element {
  const peeking = source.saves.slice(0, 3)
  const tilts = TILTS[peeking.length]
  return (
    <button type="button" className="folder" onClick={onOpen}>
      <span className="folder-back" />
      {peeking.map((save, index) => (
        <span
          key={save.id}
          className="folder-card"
          style={
            {
              '--tilt': `${tilts[index]}deg`,
              '--shift': `${(index - (peeking.length - 1) / 2) * 22}px`
            } as React.CSSProperties
          }
        >
          {save.note || (save.url ? displayUrl(save.url) : '')}
        </span>
      ))}
      <span className="folder-front">
        <span className="folder-name">{PLATFORM_LABELS[source.platform]}</span>
        <span className="folder-meta tabular">
          {source.count} {source.count === 1 ? 'save' : 'saves'}
        </span>
      </span>
    </button>
  )
}
