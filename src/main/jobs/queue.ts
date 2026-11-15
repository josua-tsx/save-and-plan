import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { Save } from '@shared/types'
import type { SavesRepo } from '../db/saves'
import { saveStatus, type JobStatus } from './status'

export type StepName = 'extract' | 'read_text' | 'describe' | 'understand' | 'embed'

/** Every save runs these steps in order. A step that fails for good still hands off to the next. */
export const STEP_ORDER: StepName[] = ['extract', 'read_text', 'describe', 'understand', 'embed']

/** Resolves with the outcome. Throwing means "try again later". */
export type Step = (save: Save) => Promise<'done' | 'empty'>

export interface JobQueue {
  /** Starts the save's processing over from the first step. */
  enqueue(saveId: string): void
  /** Reruns `step` and the steps after it, unless the save is still being processed. */
  enqueueFrom(saveId: string, step: StepName): void
  start(): void
  /** Runs the oldest due job, if there is one. Returns whether it ran one. */
  runDue(): Promise<boolean>
  stop(): void
}

interface Deps {
  db: Database.Database
  saves: SavesRepo
  steps: Record<StepName, Step>
  now?: () => Date
  onSaveChanged(id: string): void
  stepTimeoutMs?: number
}

interface JobRow {
  id: string
  save_id: string
  step: StepName
  attempts: number
}

const RETRY_DELAYS_MS = [30_000, 120_000, 600_000]
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1
const IDLE_WAKE_MS = 60_000
// A step that hangs would otherwise hold up every later save until the app restarts.
const STEP_TIMEOUT_MS = 60_000

export function createJobQueue({
  db,
  saves,
  steps,
  now = () => new Date(),
  onSaveChanged,
  stepTimeoutMs = STEP_TIMEOUT_MS
}: Deps): JobQueue {
  const insertJob = db.prepare(
    `INSERT INTO jobs (id, save_id, step, status, run_after, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', ?, ?, ?)`
  )
  const deleteJobs = db.prepare('DELETE FROM jobs WHERE save_id = ?')
  const deleteJob = db.prepare('DELETE FROM jobs WHERE id = ?')
  const nextDue = db.prepare<[string], JobRow>(
    `SELECT id, save_id, step, attempts FROM jobs
     WHERE status = 'pending' AND run_after <= ?
     ORDER BY run_after, created_at, rowid LIMIT 1`
  )
  const nextRunAfter = db.prepare<[], { run_after: string }>(
    "SELECT run_after FROM jobs WHERE status = 'pending' ORDER BY run_after LIMIT 1"
  )
  const setJob = db.prepare(
    `UPDATE jobs SET status = @status, attempts = @attempts, last_error = @lastError,
       run_after = @runAfter, updated_at = @at WHERE id = @id`
  )
  const claim = db.prepare("UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ?")
  const isRunning = db.prepare<[string], { n: number }>(
    "SELECT count(*) AS n FROM jobs WHERE id = ? AND status = 'running'"
  )
  const statusesOf = db.prepare<[string], { status: JobStatus }>(
    'SELECT status FROM jobs WHERE save_id = ?'
  )
  const resetRunning = db.prepare(
    "UPDATE jobs SET status = 'pending', updated_at = ? WHERE status = 'running'"
  )
  const activeJobs = db.prepare<[string], { n: number }>(
    "SELECT count(*) AS n FROM jobs WHERE save_id = ? AND status IN ('pending','running')"
  )
  const deleteSteps = db.prepare(
    'DELETE FROM jobs WHERE save_id = ? AND step IN (SELECT value FROM json_each(?))'
  )
  const orphans = db.prepare<[], { id: string }>(
    `SELECT id FROM saves WHERE status = 'processing' AND NOT EXISTS (
       SELECT 1 FROM jobs WHERE jobs.save_id = saves.id AND status IN ('pending','running'))`
  )

  const iso = (): string => now().toISOString()

  const enqueueNow = db.transaction((saveId: string) => {
    const at = iso()
    deleteJobs.run(saveId)
    insertJob.run(randomUUID(), saveId, STEP_ORDER[0], at, at, at)
    saves.setStatus(saveId, 'processing')
  })

  const enqueueFromNow = db.transaction((saveId: string, step: StepName): boolean => {
    if (activeJobs.get(saveId)!.n > 0) return false
    const at = iso()
    deleteSteps.run(saveId, JSON.stringify(STEP_ORDER.slice(STEP_ORDER.indexOf(step))))
    insertJob.run(randomUUID(), saveId, step, at, at, at)
    saves.setStatus(saveId, 'processing')
    return true
  })

  const takeDue = db.transaction((): JobRow | undefined => {
    const job = nextDue.get(iso())
    if (job) claim.run(iso(), job.id)
    return job
  })

  /** Returns false when the job was replaced while it ran, so its result no longer counts. */
  const finish = db.transaction(
    (job: JobRow, outcome: 'done' | 'empty' | { error: string }): boolean => {
      if (isRunning.get(job.id)!.n === 0) return false
      const at = iso()
      const queueNext = (): void => {
        const next = STEP_ORDER[STEP_ORDER.indexOf(job.step) + 1]
        if (next) insertJob.run(randomUUID(), job.save_id, next, at, at, at)
      }
      if (typeof outcome === 'string') {
        setJob.run({
          id: job.id,
          status: outcome,
          attempts: job.attempts + 1,
          lastError: null,
          runAfter: at,
          at
        })
        queueNext()
      } else {
        const attempts = job.attempts + 1
        const failed = attempts >= MAX_ATTEMPTS
        const runAfter = failed
          ? at
          : new Date(now().getTime() + RETRY_DELAYS_MS[attempts - 1]).toISOString()
        setJob.run({
          id: job.id,
          status: failed ? 'failed' : 'pending',
          attempts,
          lastError: outcome.error,
          runAfter,
          at
        })
        if (failed) queueNext()
      }
      saves.setStatus(job.save_id, saveStatus(statusesOf.all(job.save_id).map((r) => r.status)))
      return true
    }
  )

  async function runDue(): Promise<boolean> {
    const job = takeDue()
    if (!job) return false
    const save = saves.get(job.save_id)
    if (!save) {
      deleteJob.run(job.id)
      return true
    }
    let outcome: 'done' | 'empty' | { error: string }
    let deadline: ReturnType<typeof setTimeout> | undefined
    try {
      outcome = await Promise.race([
        steps[job.step](save),
        new Promise<never>((_, reject) => {
          deadline = setTimeout(
            () => reject(new Error(`Timed out after ${stepTimeoutMs} ms`)),
            stepTimeoutMs
          )
        })
      ])
    } catch (error) {
      outcome = { error: error instanceof Error ? error.message : String(error) }
    } finally {
      clearTimeout(deadline)
    }
    if (finish(job, outcome)) onSaveChanged(job.save_id)
    return true
  }

  let started = false
  let looping = false
  let timer: ReturnType<typeof setTimeout> | null = null

  function schedule(delay: number): void {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => void loop(), delay)
  }

  async function loop(): Promise<void> {
    timer = null
    if (looping || !started) return
    looping = true
    try {
      while (started && (await runDue()));
    } catch (error) {
      console.error('Background processing stopped on an error', error)
    } finally {
      looping = false
    }
    if (!started) return
    const next = nextRunAfter.get()
    const wait = next ? Date.parse(next.run_after) - now().getTime() : IDLE_WAKE_MS
    schedule(Math.min(Math.max(wait, 0), IDLE_WAKE_MS))
  }

  return {
    runDue,
    enqueue(saveId) {
      enqueueNow(saveId)
      if (started) schedule(0)
    },
    enqueueFrom(saveId, step) {
      if (enqueueFromNow(saveId, step) && started) schedule(0)
    },
    start() {
      resetRunning.run(iso())
      for (const { id } of orphans.all()) enqueueNow(id)
      started = true
      schedule(0)
    },
    stop() {
      started = false
      if (timer) clearTimeout(timer)
      timer = null
    }
  }
}
