import { useRef, useState } from 'react'
import type { FolderNameResult } from '@shared/types'
import { Icon } from './Icon'

const MAX_NAME = 50

const ERRORS = {
  invalid: 'Use 1 to 50 characters.',
  taken: 'That name is taken.'
}

/** The sidebar's name field for a new or renamed folder. Return or leaving it saves. */
export function FolderName({
  initial,
  onSubmit,
  onCancel
}: {
  initial: string
  onSubmit(name: string): Promise<FolderNameResult>
  onCancel(): void
}): React.JSX.Element {
  const [name, setName] = useState(initial)
  const [error, setError] = useState<keyof typeof ERRORS | null>(null)
  const settled = useRef(false)

  async function submit(): Promise<void> {
    if (settled.current) return
    if (!name.trim() || name.trim() === initial) {
      settled.current = true
      onCancel()
      return
    }
    settled.current = true
    const result = await onSubmit(name).catch(() => null)
    if (result && !result.ok) {
      settled.current = false
      setError(result.error)
    }
  }

  return (
    <div className="folder-name-field">
      <div className="sidebar-row sidebar-row-editing">
        <Icon name="folder" />
        <input
          className="sidebar-input"
          aria-label="Folder name"
          aria-invalid={error !== null}
          aria-describedby={error ? 'folder-name-error' : undefined}
          placeholder="Folder name"
          maxLength={MAX_NAME}
          spellCheck={false}
          autoFocus
          value={name}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setName(event.target.value)
            setError(null)
          }}
          onBlur={() => void submit()}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') void submit()
            else if (event.key === 'Escape') {
              event.stopPropagation()
              settled.current = true
              onCancel()
            }
          }}
        />
      </div>
      {error && (
        <p className="sidebar-error" id="folder-name-error" role="alert">
          {ERRORS[error]}
        </p>
      )}
    </div>
  )
}
