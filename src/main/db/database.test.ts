import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { expect, test } from 'vitest'
import { MIGRATIONS, openDatabase } from './database'

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'sap-')), 'library.db')
}

test('creates the schema once and reopens cleanly', () => {
  const file = tempFile()
  const first = openDatabase(file)
  expect(first.pragma('journal_mode', { simple: true })).toBe('wal')
  expect(first.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
  first.close()
  const second = openDatabase(file)
  expect(second.prepare('SELECT count(*) AS n FROM saves').get()).toEqual({ n: 0 })
  expect(second.prepare('SELECT count(*) AS n FROM settings').get()).toEqual({ n: 0 })
  expect(second.prepare('SELECT count(*) AS n FROM jobs').get()).toEqual({ n: 0 })
})

test('migration 2 marks existing link saves processing', () => {
  const file = tempFile()
  const v1 = new Database(file)
  v1.exec(MIGRATIONS[0])
  v1.pragma('user_version = 1')
  v1.prepare(
    `INSERT INTO saves (id, kind, url, normalized_url, platform, note, status, created_at, updated_at)
     VALUES ('a', 'link', 'https://example.com', 'https://example.com/', 'other', '', 'ready', 'x', 'x')`
  ).run()
  v1.close()

  const db = openDatabase(file)
  expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
  expect(db.prepare("SELECT status FROM saves WHERE id = 'a'").get()).toEqual({
    status: 'processing'
  })
})

test('migration 3 marks unsummarized saves processing', () => {
  const file = tempFile()
  const v2 = new Database(file)
  v2.exec(MIGRATIONS[0])
  v2.exec(MIGRATIONS[1])
  v2.pragma('user_version = 2')
  const insert = v2.prepare(
    `INSERT INTO saves (id, kind, platform, note, summary, status, created_at, updated_at)
     VALUES (?, 'screenshot', 'other', '', ?, 'ready', 'x', 'x')`
  )
  insert.run('plain', null)
  insert.run('summarized', 'Already done.')
  v2.close()
  const db = openDatabase(file)
  expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
  expect(db.prepare('SELECT id, status FROM saves ORDER BY id').all()).toEqual([
    { id: 'plain', status: 'processing' },
    { id: 'summarized', status: 'ready' }
  ])
})

test('migration 4 indexes existing saves', () => {
  const file = tempFile()
  const v3 = new Database(file)
  for (const migration of MIGRATIONS.slice(0, 3)) v3.exec(migration)
  v3.pragma('user_version = 3')
  v3.prepare(
    `INSERT INTO saves (id, kind, platform, note, status, created_at, updated_at)
     VALUES ('old', 'screenshot', 'other', 'grandma adobo', 'ready', 'x', 'x')`
  ).run()
  v3.close()
  const db = openDatabase(file)
  expect(
    db
      .prepare(
        "SELECT s.id FROM saves_fts JOIN saves s ON s.rowid = saves_fts.rowid WHERE saves_fts MATCH 'adobo'"
      )
      .all()
  ).toEqual([{ id: 'old' }])
})
