import { useEffect, useRef, useState } from 'react'
import type { ArrangeResult } from '@shared/types'
import { Icon } from './Icon'
import { arrangeMessage } from './lib/arrange'

const MAX_INSTRUCTION = 300

type Mode = 'idle' | 'open' | 'running' | 'arranged'

interface Props {
  planId: string
  onRunning(running: boolean): void
}

export function ArrangePill({ planId, onRunning }: Props): React.JSX.Element {
  const [mode, setMode] = useState<Mode>('idle')
  const [instruction, setInstruction] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  // Bumped by close, so an answer arriving after it is ignored.
  const run = useRef(0)
  const running = useRef(false)

  useEffect(
    () => () => {
      if (running.current) window.api.plans.stopArrange(planId)
    },
    [planId]
  )

  async function arrange(): Promise<void> {
    if (!instruction.trim()) return
    const mine = ++run.current
    running.current = true
    setMode('running')
    setMessage(null)
    onRunning(true)
    let result: ArrangeResult
    try {
      result = await window.api.plans.arrange(planId, instruction)
    } catch {
      result = { ok: false, error: 'offline' }
    }
    if (mine !== run.current) return
    running.current = false
    onRunning(false)
    if (result.ok) return setMode('arranged')
    setMode('open')
    setMessage(arrangeMessage(result.error))
  }

  async function undo(): Promise<void> {
    const ok = await window.api.plans.undoArrange(planId)
    setMode('open')
    if (!ok) setMessage("Couldn't undo. The plan changed since it was arranged.")
  }

  function close(): void {
    run.current++
    if (running.current) {
      running.current = false
      window.api.plans.stopArrange(planId)
      onRunning(false)
    }
    setMode('idle')
    setMessage(null)
  }

  if (mode === 'idle') {
    return (
      <button type="button" className="arrange-pill" onClick={() => setMode('open')}>
        <Icon name="sparkle" />
        Arrange with AI
      </button>
    )
  }

  const action = {
    open: { label: 'Arrange', run: () => void arrange() },
    running: { label: 'Stop', run: () => window.api.plans.stopArrange(planId) },
    arranged: { label: 'Undo', run: () => void undo() }
  }[mode]

  return (
    <div
      className="arrange-pill arrange-pill-open"
      role="group"
      aria-label="Arrange with AI"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close()
      }}
    >
      <div className="arrange-row">
        <Icon name="sparkle" />
        <input
          className="arrange-field"
          autoFocus
          placeholder="Easy meals on weekdays, the long one on Sunday"
          aria-label="How to arrange the plan"
          maxLength={MAX_INSTRUCTION}
          value={instruction}
          disabled={mode === 'running'}
          onChange={(event) => {
            setInstruction(event.target.value)
            setMessage(null)
            if (mode === 'arranged') setMode('open')
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && mode === 'open') void arrange()
          }}
        />
        <button
          type="button"
          className={mode === 'open' ? 'btn btn-primary arrange-button' : 'btn arrange-button'}
          disabled={mode === 'open' && !instruction.trim()}
          onClick={action.run}
        >
          {action.label}
        </button>
        <button type="button" className="icon-button" aria-label="Close" onClick={close}>
          <Icon name="xmark" />
        </button>
      </div>
      {message && (
        <p className="arrange-message" role="status">
          {message}
        </p>
      )}
    </div>
  )
}
