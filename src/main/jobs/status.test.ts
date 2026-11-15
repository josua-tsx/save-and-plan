import { expect, test } from 'vitest'
import { saveStatus, type JobStatus } from './status'

test.each<[JobStatus[], string]>([
  [[], 'ready'],
  [['done'], 'ready'],
  [['done', 'pending'], 'processing'],
  [['running'], 'processing'],
  [['empty'], 'partial'],
  [['done', 'failed'], 'partial'],
  [['failed', 'pending'], 'processing']
])('%j gives %s', (statuses, expected) => {
  expect(saveStatus(statuses)).toBe(expected)
})
