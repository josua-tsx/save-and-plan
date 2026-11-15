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
  // Later migrations rerun every save, so this one is checked by itself.
  v2.exec(MIGRATIONS[2])
  expect(v2.prepare('SELECT id, status FROM saves ORDER BY id').all()).toEqual([
    { id: 'plain', status: 'processing' },
    { id: 'summarized', status: 'ready' }
  ])
  v2.close()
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

test('changing a column search ignores leaves the index alone', () => {
  const db = openDatabase(tempFile())
  db.prepare(
    `INSERT INTO saves (id, kind, platform, note, status, created_at, updated_at)
     VALUES ('a', 'screenshot', 'other', 'grandma adobo', 'processing', 'x', 'x')`
  ).run()
  const count = (): number => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n
  const before = count()
  db.prepare("UPDATE saves SET status = 'ready', updated_at = 'y' WHERE id = 'a'").run()
  expect(count() - before).toBe(1)
  db.prepare("UPDATE saves SET note = 'grandma sinigang' WHERE id = 'a'").run()
  const match = (word: string): unknown[] =>
    db.prepare('SELECT rowid FROM saves_fts WHERE saves_fts MATCH ?').all(word)
  expect(match('sinigang')).toHaveLength(1)
  expect(match('adobo')).toHaveLength(0)
})

test('migration 6 adds plans', () => {
  const db = openDatabase(tempFile())
  db.prepare(
    `INSERT INTO saves (id, kind, platform, note, status, created_at, updated_at)
     VALUES ('s', 'link', 'other', '', 'ready', 'x', 'x')`
  ).run()
  db.prepare(
    `INSERT INTO plans (id, name, start_day, end_day, created_at, updated_at)
     VALUES ('p', 'Week', '2026-11-15', '2026-11-21', 'x', 'x')`
  ).run()
  db.prepare(
    `INSERT INTO plan_items (id, plan_id, save_id, day, position) VALUES ('i', 'p', 's', '2026-11-15', 0)`
  ).run()
  db.prepare("DELETE FROM saves WHERE id = 's'").run()
  expect(db.prepare('SELECT count(*) AS n FROM plan_items').get()).toEqual({ n: 0 })
  expect(db.prepare("SELECT reminder_time FROM plans WHERE id = 'p'").get()).toEqual({
    reminder_time: '09:00'
  })
})

test('migration 7 adds reminded_day', () => {
  const db = openDatabase(tempFile())
  db.prepare(
    `INSERT INTO plans (id, name, start_day, end_day, created_at, updated_at)
     VALUES ('p', 'Week', '2026-11-15', '2026-11-21', 'x', 'x')`
  ).run()
  expect(db.prepare("SELECT reminded_day FROM plans WHERE id = 'p'").get()).toEqual({
    reminded_day: null
  })
})

test('migration 8 adds embedded_hash and leaves saves alone', () => {
  const file = tempFile()
  const v7 = new Database(file)
  for (const migration of MIGRATIONS.slice(0, 7)) v7.exec(migration)
  v7.pragma('user_version = 7')
  v7.prepare(
    `INSERT INTO saves (id, kind, platform, note, summary, status, created_at, updated_at)
     VALUES ('a', 'screenshot', 'other', '', 'Done.', 'ready', 'x', 'x')`
  ).run()
  v7.close()
  const db = openDatabase(file)
  expect(db.prepare('SELECT status, embedded_hash FROM saves').get()).toEqual({
    status: 'ready',
    embedded_hash: null
  })
})

test('migration 9 keeps each extracted title', () => {
  const file = tempFile()
  const v8 = new Database(file)
  for (const migration of MIGRATIONS.slice(0, 8)) v8.exec(migration)
  v8.pragma('user_version = 8')
  v8.prepare(
    `INSERT INTO saves (id, kind, platform, note, title, summary, status, created_at, updated_at)
     VALUES ('a', 'link', 'other', '', 'Pasta night', 'Done.', 'ready', 'x', 'x')`
  ).run()
  v8.close()
  const db = openDatabase(file)
  expect(db.prepare('SELECT title, extracted_title, title_edited FROM saves').get()).toEqual({
    title: 'Pasta night',
    extracted_title: 'Pasta night',
    title_edited: 0
  })
})
