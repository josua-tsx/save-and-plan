import { useEffect, useRef, useState } from 'react'
import type { Folder, Save } from '@shared/types'
import { Icon } from './Icon'
import {
  PLATFORM_LABELS,
  displayUrl,
  formatDuration,
  formatSaveDate,
  mediaUrl,
  photoOf
} from './lib/format'

const MAX_TITLE = 200

interface Props {
  save: Save
  /** Every folder, by name. */
  folders: Folder[]
  /** Opens with the title focused and selected, as the card menu's Edit does. */
  editTitle: boolean
  onOpenPlan(planId: string): void
}

/** Saves on blur. Escape puts back what was there before editing. */
function EditableText({
  value,
  placeholder,
  multiline,
  label,
  autoFocus = false,
  onCommit
}: {
  value: string
  placeholder: string
  multiline: boolean
  label: string
  autoFocus?: boolean
  onCommit(next: string): void
}): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const reverting = useRef(false)
  const shared = {
    'aria-label': label,
    placeholder,
    spellCheck: multiline,
    value: draft ?? value,
    autoFocus,
    onFocus: (event: React.FocusEvent<HTMLTextAreaElement>) => {
      setDraft(value)
      if (autoFocus) event.currentTarget.select()
    },
    // A title stays one line even when a pasted title held line breaks.
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
      setDraft(multiline ? event.target.value : event.target.value.replace(/\s*\n\s*/g, ' ')),
    onBlur: () => {
      if (!reverting.current && draft !== null && draft.trim() !== value) onCommit(draft)
      reverting.current = false
      setDraft(null)
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        reverting.current = true
        event.currentTarget.blur()
      } else if (event.key === 'Enter' && (!multiline || event.metaKey)) {
        event.preventDefault()
        event.currentTarget.blur()
      }
    }
  }
  return (
    <textarea
      className={multiline ? 'detail-note' : 'detail-title'}
      rows={1}
      maxLength={multiline ? undefined : MAX_TITLE}
      {...shared}
    />
  )
}

export function SaveDetail({ save, folders, editTitle, onOpenPlan }: Props): React.JSX.Element {
  const [plans, setPlans] = useState<{ id: string; name: string }[]>([])
  const [broken, setBroken] = useState<string | null>(null)
  const photo = photoOf(save)
  const showPhoto = photo !== null && broken !== photo
  const filed = folders.filter((folder) => save.folderIds.includes(folder.id))

  useEffect(() => {
    let current = true
    const load = (): void =>
      void window.api.plans.ofSave(save.id).then((next) => {
        if (current) setPlans(next)
      })
    load()
    const off = window.api.saves.onChanged(load)
    return () => {
      current = false
      off()
    }
  }, [save.id])

  const fallback = save.caption ?? save.summary ?? (save.url ? displayUrl(save.url) : 'Screenshot')
  const meta = [
    PLATFORM_LABELS[save.platform],
    save.author,
    save.durationSeconds !== null && formatDuration(save.durationSeconds),
    `Saved ${formatSaveDate(save.createdAt)}`,
    save.status === 'processing' && 'Processing…',
    save.status === 'partial' && 'Partial'
  ].filter(Boolean)

  return (
    <article className="detail">
      {showPhoto ? (
        <div className="detail-photo">
          <img src={mediaUrl(photo)} alt="" onError={() => setBroken(photo)} />
        </div>
      ) : save.status === 'processing' ? (
        <div className="detail-photo detail-photo-processing card-photo-processing" />
      ) : null}

      <EditableText
        label="Title"
        autoFocus={editTitle}
        value={save.title ?? ''}
        placeholder={fallback}
        multiline={false}
        onCommit={(title) => void window.api.saves.edit(save.id, { title })}
      />
      <EditableText
        label="Note"
        value={save.note}
        placeholder="Add a note"
        multiline
        onCommit={(note) => void window.api.saves.edit(save.id, { note })}
      />

      <div className="detail-actions">
        {save.url && (
          <button
            type="button"
            className="btn btn-primary detail-open"
            onClick={() => void window.api.saves.openOriginal(save.id)}
          >
            Open original
          </button>
        )}
        {save.status === 'partial' && (
          <button
            type="button"
            className="btn"
            onClick={() => void window.api.saves.retry(save.id)}
          >
            Retry
          </button>
        )}
        <button
          type="button"
          className="btn detail-delete"
          onClick={() => void window.api.saves.remove(save.id)}
        >
          Delete…
        </button>
      </div>
      {save.url && <p className="detail-link">{displayUrl(save.url)}</p>}
      <p className="detail-meta tabular">{meta.join(' · ')}</p>

      {save.summary && (
        <section className="detail-section">
          <h2 className="section-title">Summary</h2>
          <p>{save.summary}</p>
        </section>
      )}
      {save.tags.length > 0 && (
        <ul className="detail-tags" aria-label="Tags">
          {save.tags.map((tag) => (
            <li key={tag} className="detail-tag">
              {tag}
            </li>
          ))}
        </ul>
      )}
      <section className="detail-section">
        <h2 className="section-title">Folders</h2>
        <ul className="detail-tags detail-folders" aria-label="Folders">
          {filed.map((folder) => (
            <li key={folder.id} className="detail-folder">
              {folder.name}
              <button
                type="button"
                className="detail-folder-remove"
                aria-label={`Remove from ${folder.name}`}
                onClick={() => void window.api.folders.remove(folder.id, save.id)}
              >
                <Icon name="xmark" size={10} />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="btn detail-folder-add"
              onClick={() => void window.api.folders.pickMenu([save.id])}
            >
              Add to folder…
            </button>
          </li>
        </ul>
      </section>
      {save.extractedText?.trim() && (
        <details className="detail-section detail-text">
          <summary className="section-title">Text in image</summary>
          <p>{save.extractedText}</p>
        </details>
      )}
      {plans.length > 0 && (
        <section className="detail-section">
          <h2 className="section-title">In plans</h2>
          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              className="sidebar-row detail-plan"
              onClick={() => onOpenPlan(plan.id)}
            >
              <Icon name="calendar" />
              <span className="sidebar-row-label">{plan.name}</span>
            </button>
          ))}
        </section>
      )}
    </article>
  )
}
