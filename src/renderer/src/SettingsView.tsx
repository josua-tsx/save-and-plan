import { useEffect, useState } from 'react'
import type { GeminiKeyState } from '@shared/types'
import { Icon } from './Icon'

type Failure = 'invalid' | 'unavailable' | 'other'

function statusText(state: GeminiKeyState | null, failed: Failure | null): string {
  if (failed === 'invalid')
    return "That doesn't look like a Gemini key. Copy it from AI Studio again."
  if (failed === 'unavailable') return 'Could not save the key. Keychain encryption is unavailable.'
  if (failed === 'other') return 'Could not save the key. Try again.'
  if (!state) return ''
  if (!state.set) return 'Not set. Image descriptions are skipped.'
  if (state.rejected) return "Gemini didn't accept this key. Check it and save it again."
  return 'Saved.'
}

export function SettingsView(): React.JSX.Element {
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
    <div className="settings">
      <div className="settings-tabs">
        <span className="settings-tab" aria-current="page">
          <Icon name="sparkle" size={18} />
          AI
        </span>
      </div>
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
          {statusText(state, failed)}
        </p>
        <p className="settings-note">
          The key is encrypted with your Keychain and stays in this app. Gemini receives images for
          descriptions and text for search.
        </p>
      </form>
    </div>
  )
}
