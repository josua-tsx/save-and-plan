import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDatabase } from './database'

test('creates the schema once and reopens cleanly', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'sap-')), 'library.db')
  const first = openDatabase(file)
  expect(first.pragma('journal_mode', { simple: true })).toBe('wal')
  expect(first.pragma('user_version', { simple: true })).toBe(1)
  first.close()
  const second = openDatabase(file)
  expect(second.prepare('SELECT count(*) AS n FROM saves').get()).toEqual({ n: 0 })
  expect(second.prepare('SELECT count(*) AS n FROM settings').get()).toEqual({ n: 0 })
})
