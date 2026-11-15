import type { Save } from '@shared/types'

/** `empty`: the step finished and found nothing useful. It is not retried. */
export type JobStatus = 'pending' | 'running' | 'done' | 'empty' | 'failed'

export function saveStatus(statuses: JobStatus[]): Save['status'] {
  if (statuses.some((s) => s === 'pending' || s === 'running')) return 'processing'
  if (statuses.some((s) => s === 'empty' || s === 'failed')) return 'partial'
  return 'ready'
}
