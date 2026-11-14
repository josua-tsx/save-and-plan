import { useEffect, useRef, useState } from 'react'
import './save.css'

export function SaveView(): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [invalid, setInvalid] = useState(false)
  const linkRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLInputElement>(null)
  const saving = useRef(false)

  useEffect(
    () =>
      window.api.saveWindow.onOpen(({ url: clipboardUrl }) => {
        setUrl(clipboardUrl ?? '')
        setNote('')
        setInvalid(false)
        requestAnimationFrame(() => {
          ;(clipboardUrl ? noteRef : linkRef).current?.focus()
          requestAnimationFrame(() => window.api.saveWindow.shown())
        })
      }),
    []
  )

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault()
    if (saving.current) return
    saving.current = true
    try {
      const result = await window.api.saves.createLink({ url, note })
      if (!result.ok) {
        setInvalid(true)
        linkRef.current?.focus()
      }
    } finally {
      saving.current = false
    }
  }

  return (
    <form
      className="save"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') window.api.saveWindow.close()
      }}
    >
      <input
        ref={linkRef}
        className="save-field"
        aria-label="Link"
        aria-invalid={invalid}
        aria-describedby={invalid ? 'save-error' : undefined}
        placeholder="Link"
        spellCheck={false}
        value={url}
        onChange={(event) => {
          setUrl(event.target.value)
          setInvalid(false)
        }}
      />
      <input
        ref={noteRef}
        className="save-field"
        aria-label="Note (optional)"
        placeholder="Note (optional)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <p className="save-hint" id="save-error" role={invalid ? 'alert' : undefined}>
        {invalid ? (
          <span className="save-error">Enter a valid link</span>
        ) : (
          'Enter to save · Esc to close'
        )}
      </p>
      <button type="submit" hidden />
    </form>
  )
}
