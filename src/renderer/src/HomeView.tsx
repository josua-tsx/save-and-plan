import { useState } from 'react'
import type { Folder, Platform, Save } from '@shared/types'
import { Icon } from './Icon'
import { formatAccelerator } from './lib/accelerator'
import { PLATFORM_LABELS, type Source } from './lib/format'
import { FolderStack, SaveCard } from './SaveCard'

interface Props {
  saves: Save[]
  sources: Source[]
  /** Each folder's saves, newest first. */
  folders: { folder: Folder; saves: Save[] }[]
  accelerator: string
  onOpenSource(platform: Platform): void
  onOpenFolder(folderId: string): void
  onOpenSave(saveId: string): void
}

const ERRORS = {
  invalid_url: "That isn't a link",
  invalid_image: "That image can't be saved. Use a PNG, JPEG, GIF, or WebP.",
  failed: "Couldn't save. Try again."
}

export function HomeView({
  saves,
  sources,
  folders,
  accelerator,
  onOpenSource,
  onOpenFolder,
  onOpenSave
}: Props): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [error, setError] = useState<keyof typeof ERRORS | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault()
    if (saving || !url.trim()) return
    setSaving(true)
    try {
      const result = await window.api.saves.createLink({ url, note: '' })
      if (result.ok) setUrl('')
      else setError(result.error)
    } catch {
      setError('failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="home">
      <header className="page-head">
        <h1 className="page-title">Your saves</h1>
        <span className="page-meta tabular">
          {saves.length} {saves.length === 1 ? 'save' : 'saves'}
        </span>
      </header>

      <form className="save-box" onSubmit={submit}>
        <div className="save-box-row">
          <Icon name="link" size={18} />
          <input
            className="save-box-field"
            aria-label="Link"
            aria-invalid={error === 'invalid_url'}
            aria-describedby="save-box-hint"
            placeholder="Paste a link to save it"
            spellCheck={false}
            value={url}
            onChange={(event) => {
              setUrl(event.target.value)
              setError(null)
            }}
          />
          <button type="submit" className="btn btn-primary save-box-button" disabled={saving}>
            Save ↵
          </button>
        </div>
        <p className="save-box-hints" id="save-box-hint" role={error ? 'alert' : undefined}>
          {error ? (
            ERRORS[error]
          ) : (
            <>
              <span>
                <span className="kbd">{formatAccelerator(accelerator)}</span> from any app
              </span>
              <span>
                <span className="kbd">⌘V</span> a copied link
              </span>
            </>
          )}
        </p>
      </form>

      {saves.length === 0 ? (
        <p className="empty">
          No saves yet. Copy a link and press {formatAccelerator(accelerator)}.
        </p>
      ) : (
        <>
          <section className="home-section">
            <h2 className="section-title">Just saved</h2>
            <div className="grid">
              {saves.slice(0, 4).map((save) => (
                <SaveCard key={save.id} save={save} onCardClick={() => onOpenSave(save.id)} />
              ))}
            </div>
          </section>
          {folders.length > 0 && (
            <section className="home-section">
              <h2 className="section-title">Your folders</h2>
              <div className="folders">
                {folders.slice(0, 6).map(({ folder, saves: held }) => (
                  <FolderStack
                    key={folder.id}
                    name={folder.name}
                    saves={held}
                    onOpen={() => onOpenFolder(folder.id)}
                    onContextMenu={() => void window.api.folders.rowMenu(folder.id)}
                  />
                ))}
              </div>
            </section>
          )}
          <section className="home-section">
            <h2 className="section-title">By source</h2>
            <div className="folders">
              {sources.slice(0, 6).map((source) => (
                <FolderStack
                  key={source.platform}
                  name={PLATFORM_LABELS[source.platform]}
                  saves={source.saves}
                  onOpen={() => onOpenSource(source.platform)}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
