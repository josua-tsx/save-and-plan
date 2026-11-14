import { useEffect, useRef, useState } from 'react'
import type { Platform, Save, ShortcutState } from '@shared/types'
import { formatAccelerator } from './lib/accelerator'
import { ShortcutBanner } from './ShortcutBanner'
import './library.css'

const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  reddit: 'Reddit',
  pinterest: 'Pinterest',
  other: 'Link'
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric'
})

const MESSAGE_MS = 3000

export function LibraryView(): React.JSX.Element {
  const [saves, setSaves] = useState<Save[] | null>(null)
  const [shortcut, setShortcut] = useState<ShortcutState | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const rows = useRef(new Map<string, HTMLLIElement>())

  useEffect(() => {
    // The highlight is asked for after each load, not carried on the event, so it still
    // arrives when this window was closed at the moment a duplicate was found.
    async function load(): Promise<void> {
      setSaves(await window.api.saves.list())
      setHighlightId(await window.api.saves.takeHighlight())
    }
    void load()
    void window.api.shortcut.get().then(setShortcut)
    return window.api.saves.onChanged(() => void load())
  }, [])

  useEffect(() => {
    if (!highlightId) return
    rows.current.get(highlightId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const timer = setTimeout(() => setHighlightId(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [highlightId])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // FR-3: pasting a link anywhere in the window opens the save window with it filled in.
  useEffect(() => {
    async function onPaste(event: ClipboardEvent): Promise<void> {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      const text = event.clipboardData?.getData('text/plain') ?? ''
      const opened = await window.api.saveWindow.openWith(text)
      if (!opened) setNotice("That isn't a link")
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  return (
    <main className="library">
      {/* Phase 5 puts today's plan strip here. */}
      <section data-slot="plan-strip" />
      <ShortcutBanner shortcut={shortcut} onChange={setShortcut} />
      {notice && (
        <div className="banner" role="status">
          {notice}
        </div>
      )}
      {saves?.length === 0 && (
        <p className="library-empty">
          No saves yet. Copy a link and press{' '}
          {formatAccelerator(shortcut?.accelerator ?? 'Control+Alt+S')}.
        </p>
      )}
      <ul className="library-list">
        {saves?.map((save) => (
          <li
            key={save.id}
            ref={(element) => {
              if (element) rows.current.set(save.id, element)
              else rows.current.delete(save.id)
            }}
          >
            <button
              type="button"
              className={save.id === highlightId ? 'save-row save-row-highlight' : 'save-row'}
              onClick={() => void window.api.saves.openOriginal(save.id)}
            >
              <span className="save-row-meta">
                <span className="save-row-platform">{PLATFORM_LABELS[save.platform]}</span>
                {save.id === highlightId && <span className="save-row-flag">Already saved</span>}
                <time dateTime={save.createdAt}>{dateFormat.format(new Date(save.createdAt))}</time>
              </span>
              {save.note && <span className="save-row-note">{save.note}</span>}
              <span className="save-row-url">{save.url}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
