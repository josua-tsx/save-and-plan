import { useEffect, useState } from 'react'
import type { Appearance, GeminiKeyState, ShortcutState } from '@shared/types'
import { Icon, type IconName } from './Icon'
import { acceleratorFromKeyEvent, formatAccelerator } from './lib/accelerator'
import { importStatus } from './lib/importCopy'

type Tab = 'general' | 'library' | 'ai'
type Failure = 'invalid' | 'unavailable' | 'other'

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'general', label: 'General', icon: 'gear' },
  { id: 'library', label: 'Library', icon: 'folder' },
  { id: 'ai', label: 'AI', icon: 'sparkle' }
]

const APPEARANCES: { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
]

function keyStatus(state: GeminiKeyState | null, failed: Failure | null): string {
  if (failed === 'invalid')
    return "That doesn't look like a Gemini key. Copy it from AI Studio again."
  if (failed === 'unavailable') return 'Could not save the key. Keychain encryption is unavailable.'
  if (failed === 'other') return 'Could not save the key. Try again.'
  if (!state) return ''
  if (!state.set) return 'Not set. Image descriptions are skipped.'
  if (state.rejected) return "Gemini didn't accept this key. Check it and save it again."
  return 'Saved.'
}

function General(): React.JSX.Element {
  const [appearance, setAppearance] = useState<Appearance | null>(null)
  const [shortcut, setShortcut] = useState<ShortcutState | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [taken, setTaken] = useState(false)

  useEffect(() => {
    void window.api.settings.appearance().then(setAppearance)
    void window.api.shortcut.get().then(setShortcut)
  }, [])

  async function choose(value: Appearance): Promise<void> {
    setAppearance(value)
    setAppearance(await window.api.settings.setAppearance(value))
  }

  async function capture(event: React.KeyboardEvent<HTMLInputElement>): Promise<void> {
    if (event.key === 'Tab') return
    event.preventDefault()
    const field = event.currentTarget
    if (event.key === 'Escape') {
      field.blur()
      return
    }
    const accelerator = acceleratorFromKeyEvent(event.nativeEvent)
    if (!accelerator) return
    const next = await window.api.shortcut.set(accelerator)
    setTaken(!next.registered)
    if (next.registered) {
      setShortcut(next)
      field.blur()
    }
  }

  return (
    <div className="settings-body">
      <div className="form-row">
        <span className="form-label">Appearance:</span>
        <span className="segmented" role="radiogroup" aria-label="Appearance">
          {APPEARANCES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={appearance === option.value}
              className="segment"
              onClick={() => void choose(option.value)}
            >
              {option.label}
            </button>
          ))}
        </span>
      </div>
      <label className="form-row">
        <span className="form-label">Save shortcut:</span>
        <input
          className="text-field shortcut-field"
          readOnly
          aria-describedby="shortcut-note"
          placeholder="Press keys"
          value={capturing || !shortcut ? '' : formatAccelerator(shortcut.accelerator)}
          onFocus={() => setCapturing(true)}
          onBlur={() => setCapturing(false)}
          onKeyDown={(event) => void capture(event)}
        />
      </label>
      <p className="settings-note" id="shortcut-note" role={taken ? 'alert' : undefined}>
        {taken
          ? 'That one is used by another app. Try another.'
          : 'Copies the link on your clipboard into a new save from any app. Click the field and press new keys to change it.'}
      </p>
    </div>
  )
}

function Library(): React.JSX.Element {
  const [status, setStatus] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  async function run(action: () => Promise<string | null>): Promise<void> {
    setWorking(true)
    setStatus(null)
    try {
      setStatus(await action())
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="settings-body">
      <div className="form-row">
        <span className="form-label">Export:</span>
        <button
          type="button"
          className="btn"
          disabled={working}
          onClick={() =>
            void run(async () => ((await window.api.settings.exportLibrary()) ? 'Exported.' : null))
          }
        >
          Export library…
        </button>
      </div>
      <p className="settings-note">
        Writes your saves, folders, plans, and images to a folder you choose. The Gemini key stays
        out.
      </p>
      <div className="form-row">
        <span className="form-label">Import:</span>
        <button
          type="button"
          className="btn"
          disabled={working}
          onClick={() =>
            void run(async () => {
              const result = await window.api.settings.importLibrary()
              return result ? importStatus(result) : null
            })
          }
        >
          Import library…
        </button>
      </div>
      <p className="settings-note" role="status">
        {status ?? 'Adds the saves and folders from an export. Saves already here are skipped.'}
      </p>
    </div>
  )
}

function Ai(): React.JSX.Element {
  const [state, setState] = useState<GeminiKeyState | null>(null)
  const [draft, setDraft] = useState('')
  const [failed, setFailed] = useState<Failure | null>(null)

  useEffect(() => {
    void window.api.settings.geminiKeyState().then(setState)
  }, [])

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault()
    if (!draft.trim()) return
    try {
      const result = await window.api.settings.setGeminiKey(draft)
      // The key is dropped from the page as soon as main has it, kept or not.
      setDraft('')
      if (result.ok) {
        setState(result.state)
        setFailed(null)
      } else setFailed(result.reason)
    } catch {
      setDraft('')
      setFailed('other')
    }
  }

  async function remove(): Promise<void> {
    setState(await window.api.settings.clearGeminiKey())
    setFailed(null)
  }

  return (
    <form className="settings-body" onSubmit={save}>
      <label className="form-row">
        <span className="form-label">Gemini API key:</span>
        <input
          className="text-field"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={state?.set ? 'Saved. Paste a new key to replace it.' : ''}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <div className="form-row">
        <span className="form-label" />
        <span className="settings-actions">
          <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
            Save
          </button>
          <button type="button" className="btn" disabled={!state?.set} onClick={remove}>
            Remove
          </button>
        </span>
      </div>
      <p className="settings-note" role="status">
        {keyStatus(state, failed)}
      </p>
      <p className="settings-note">
        The key is encrypted with your Keychain and stays in this app. Gemini receives images for
        descriptions and text for search.
      </p>
    </form>
  )
}

export function SettingsView(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('general')
  return (
    <div className="settings">
      <div className="settings-tabs" role="tablist" aria-label="Settings">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className="settings-tab"
            onClick={() => setTab(entry.id)}
          >
            <Icon name={entry.icon} size={18} />
            {entry.label}
          </button>
        ))}
      </div>
      {tab === 'general' ? <General /> : tab === 'library' ? <Library /> : <Ai />}
    </div>
  )
}
