import { expect, test } from 'vitest'
import { importStatus } from './importCopy'

test('counts what came in and what was skipped', () => {
  expect(importStatus({ ok: true, added: 12, skipped: 3 })).toBe(
    'Added 12 saves. Skipped 3 already here.'
  )
  expect(importStatus({ ok: true, added: 1, skipped: 0 })).toBe('Added 1 save.')
})

test('nothing new', () => {
  expect(importStatus({ ok: true, added: 0, skipped: 15 })).toBe(
    'Nothing new. All 15 saves are already here.'
  )
  expect(importStatus({ ok: true, added: 0, skipped: 1 })).toBe(
    'Nothing new. Its 1 save is already here.'
  )
  expect(importStatus({ ok: true, added: 0, skipped: 0 })).toBe(
    'Nothing new. The export has no saves.'
  )
})

test('refusals', () => {
  expect(importStatus({ ok: false, error: 'not_export' })).toBe(
    "That folder isn't a Save and Plan export."
  )
  expect(importStatus({ ok: false, error: 'newer' })).toContain('newer version')
})
