import Database from 'better-sqlite3'
import { expect, test } from 'vitest'

test('better-sqlite3 loads and supports FTS5', () => {
  const db = new Database(':memory:')
  db.exec('CREATE VIRTUAL TABLE t USING fts5(body)')
  expect(db.prepare('SELECT 1 AS n').get()).toEqual({ n: 1 })
})
