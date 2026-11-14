import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createSavesRepo, type SavesRepo } from './saves'

let repo: SavesRepo
let clock: number
beforeEach(() => {
  clock = Date.parse('2026-11-14T09:00:00.000Z')
  repo = createSavesRepo(openDatabase(':memory:'), () => new Date(clock++))
})

test('creates a link save', () => {
  const r = repo.createLink({ url: 'https://youtu.be/abc123?si=XYZ', note: '  AI captions tool ' })
  if (!r.ok) throw new Error('expected ok')
  expect(r.duplicate).toBe(false)
  expect(r.save).toMatchObject({
    kind: 'link',
    url: 'https://youtu.be/abc123?si=XYZ',
    platform: 'youtube',
    note: 'AI captions tool',
    status: 'ready',
    done: false,
    createdAt: '2026-11-14T09:00:00.000Z',
    updatedAt: '2026-11-14T09:00:00.000Z'
  })
  expect(r.save.id).toMatch(/^[0-9a-f-]{36}$/)
  expect(repo.get(r.save.id)).toEqual(r.save)
})

test('lists newest first', () => {
  repo.createLink({ url: 'https://example.com/a', note: '' })
  repo.createLink({ url: 'https://example.com/b', note: '' })
  expect(repo.list().map((s) => s.url)).toEqual(['https://example.com/b', 'https://example.com/a'])
})

test('returns the existing save for the same post in another link shape', () => {
  const first = repo.createLink({ url: 'https://www.youtube.com/watch?v=abc123', note: 'pasta' })
  const again = repo.createLink({ url: 'https://youtu.be/abc123?utm_source=share', note: 'other' })
  if (!first.ok || !again.ok) throw new Error('expected ok')
  expect(again.duplicate).toBe(true)
  expect(again.save.id).toBe(first.save.id)
  expect(again.save.note).toBe('pasta')
  expect(repo.list()).toHaveLength(1)
})

test('a duplicate fills an empty note', () => {
  repo.createLink({ url: 'https://example.com/a', note: '' })
  const again = repo.createLink({ url: 'https://example.com/a/', note: 'try this' })
  if (!again.ok) throw new Error('expected ok')
  expect(again.save.note).toBe('try this')
})

test.each(['', 'not a link', 'javascript:alert(1)', 'file:///etc/passwd'])(
  'rejects %j and writes nothing',
  (url) => {
    expect(repo.createLink({ url, note: 'x' })).toEqual({ ok: false, error: 'invalid_url' })
    expect(repo.list()).toEqual([])
  }
)

test('stores a long note with emoji and line breaks unchanged', () => {
  const note = 'line one\nline two 🍝 ' + 'x'.repeat(5000)
  const r = repo.createLink({ url: 'https://example.com/n', note })
  if (!r.ok) throw new Error('expected ok')
  expect(repo.get(r.save.id)?.note).toBe(note)
})

test('reports a failed write instead of throwing', () => {
  const db = openDatabase(':memory:')
  const failing = createSavesRepo(db)
  db.exec('DROP TABLE saves')
  expect(failing.createLink({ url: 'https://example.com/a', note: '' })).toEqual({
    ok: false,
    error: 'failed'
  })
})
