import { useEffect, useState } from 'react'
import type { ShortcutState } from '@shared/types'
import { acceleratorFromKeyEvent, formatAccelerator } from './lib/accelerator'

interface Props {
  shortcut: ShortcutState | null
  onChange(next: ShortcutState): void
}

/** Shown only when the save shortcut could not be registered. Lets you press a replacement. */
export function ShortcutBanner({ shortcut, onChange }: Props): React.JSX.Element | null {
  const [attempt, setAttempt] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [confirmed, setConfirmed] = useState<string | null>(null)

  useEffect(() => {
    if (!confirmed) return
    const timer = setTimeout(() => setConfirmed(null), 3000)
    return () => clearTimeout(timer)
  }, [confirmed])

  if (confirmed) {
    return (
      <div className="banner" role="status">
        Shortcut set to {formatAccelerator(confirmed)}
      </div>
    )
  }
  if (!shortcut || shortcut.registered) return null

  async function capture(event: React.KeyboardEvent): Promise<void> {
    if (event.key === 'Tab') return
    event.preventDefault()
    const accelerator = acceleratorFromKeyEvent(event.nativeEvent)
    if (!accelerator) return
    setAttempt(accelerator)
    const next = await window.api.shortcut.set(accelerator)
    if (next.registered) {
      setConfirmed(next.accelerator)
      setFailed(false)
      setAttempt(null)
      onChange(next)
    } else {
      setFailed(true)
    }
  }

  return (
    <div className="banner banner-warning" role="alert">
      <span>
        The shortcut {formatAccelerator(shortcut.accelerator)} is used by another app. Press a new
        one:
      </span>
      <input
        className="banner-capture"
        aria-label="New shortcut"
        readOnly
        placeholder="Press keys"
        value={attempt ? formatAccelerator(attempt) : ''}
        onKeyDown={capture}
      />
      {failed && <span>That one is taken too. Try another.</span>}
    </div>
  )
}
