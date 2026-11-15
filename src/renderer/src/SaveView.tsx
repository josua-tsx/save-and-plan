import { useEffect, useRef, useState } from 'react'
import type { Platform } from '@shared/types'
import { Icon } from './Icon'
import { PLATFORM_LABELS } from './lib/format'
import { singleImage } from './lib/images'
import './save.css'

const ERRORS = {
  invalid_url: 'Enter a valid link',
  invalid_image: "That image can't be saved. Use a PNG, JPEG, GIF, or WebP.",
  failed: "Couldn't save. Try again."
}

export function SaveView(): React.JSX.Element {
  const [url, setUrl] = useState('')
  // Known only for the link the window opened with; editing the link clears it.
  const [platform, setPlatform] = useState<Platform | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<keyof typeof ERRORS | null>(null)
  const [image, setImage] = useState<{ bytes: Uint8Array; previewUrl: string } | null>(null)
  const previewUrl = useRef<string | null>(null)
  const invalid = error === 'invalid_url'
  const linkRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLInputElement>(null)
  const saving = useRef(false)

  function attach(bytes: Uint8Array | null): void {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = bytes ? URL.createObjectURL(new Blob([new Uint8Array(bytes)])) : null
    setImage(bytes && previewUrl.current ? { bytes, previewUrl: previewUrl.current } : null)
  }

  useEffect(
    () =>
      window.api.saveWindow.onOpen(({ url: clipboardUrl, platform: clipboardPlatform, image }) => {
        setUrl(clipboardUrl ?? '')
        setPlatform(clipboardPlatform)
        setNote('')
        setError(null)
        attach(image)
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
      const result = image
        ? await window.api.saves.createScreenshot({ image: image.bytes, url, note })
        : await window.api.saves.createLink({ url, note })
      if (!result.ok) {
        setError(result.error)
        if (result.error === 'invalid_url') linkRef.current?.focus()
      }
    } catch {
      setError('failed')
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
      onPaste={(event) => {
        const file = singleImage(event.clipboardData.files)
        if (!file) return
        event.preventDefault()
        void file.arrayBuffer().then((bytes) => {
          attach(new Uint8Array(bytes))
          setError(null)
        })
      }}
    >
      <div className="save-top">
        {image ? (
          <img className="save-image" src={image.previewUrl} alt="Screenshot to save" />
        ) : (
          <Icon name={platform === 'youtube' ? 'playRectangle' : 'link'} size={14} />
        )}
        <input
          ref={linkRef}
          className="save-url"
          aria-label="Link"
          aria-invalid={invalid}
          aria-describedby={error ? 'save-error' : undefined}
          placeholder={image ? "Add the post's link (optional)" : 'Paste a link'}
          spellCheck={false}
          value={url}
          onChange={(event) => {
            setUrl(event.target.value)
            setPlatform(null)
            setError(null)
          }}
        />
        {platform && <span>{PLATFORM_LABELS[platform]}</span>}
      </div>
      <input
        ref={noteRef}
        className="save-note"
        aria-label="Note (optional)"
        placeholder="Add a note…"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="save-footer">
        <span className="save-error" id="save-error" role={error ? 'alert' : undefined}>
          {error && ERRORS[error]}
        </span>
        <button type="submit" className="save-submit">
          Save ↵
        </button>
        <span className="kbd">Esc</span>
      </div>
    </form>
  )
}
