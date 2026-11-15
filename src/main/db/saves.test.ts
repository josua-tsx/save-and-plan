import type Database from 'better-sqlite3'
import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createSavesRepo, type SavesRepo } from './saves'

let db: Database.Database
let repo: SavesRepo
let clock: number
beforeEach(() => {
  clock = Date.parse('2026-11-14T09:00:00.000Z')
  db = openDatabase(':memory:')
  repo = createSavesRepo(db, () => new Date(clock++))
})

test('a duplicate that fills an empty note says so', () => {
  const first = repo.createLink({ url: 'https://example.com/a', note: '' })
  if (!first.ok) throw new Error('expected ok')
  const again = repo.createLink({ url: 'https://example.com/a', note: 'pasta' })
  expect(again).toMatchObject({ ok: true, duplicate: true, noteAdded: true })
  const third = repo.createLink({ url: 'https://example.com/a', note: 'other' })
  expect(third).toMatchObject({ ok: true, duplicate: true, noteAdded: false })
})

test('lists saves missing an embedding or an image description', () => {
  const link = repo.createLink({ url: 'https://example.com/a', note: 'x' })
  const shot = repo.createScreenshot({ url: '', note: '', screenshotPath: 'screenshots/a.png' })
  if (!link.ok || !shot.ok) throw new Error('expected ok')
  repo.setStatus(link.save.id, 'ready')
  expect(repo.withoutEmbedding()).toEqual([link.save.id])
  repo.setStatus(shot.save.id, 'partial')
  expect(repo.withoutEmbedding().sort()).toEqual([link.save.id, shot.save.id].sort())
  expect(repo.withoutDescription()).toEqual([shot.save.id])
  repo.setEmbedding(link.save.id, new Float32Array([1]), 'h')
  expect(repo.withoutEmbedding()).toEqual([shot.save.id])
})

test('stored embeddings stay current after a write', () => {
  const r = repo.createLink({ url: 'https://example.com/a', note: 'x' })
  if (!r.ok) throw new Error('expected ok')
  expect(repo.embeddings()).toEqual([])
  repo.setEmbedding(r.save.id, new Float32Array([1, 2]), 'h1')
  expect([...repo.embeddings()[0].vector]).toEqual([1, 2])
  repo.setEmbedding(r.save.id, new Float32Array([3, 4]), 'h2')
  expect([...repo.embeddings()[0].vector]).toEqual([3, 4])
})

test('reading 5000 stored embeddings is quick', () => {
  const db = openDatabase(':memory:')
  const big = createSavesRepo(db)
  db.transaction(() => {
    for (let i = 0; i < 5000; i++) {
      const r = big.createLink({ url: `https://example.com/${i}`, note: 'x' })
      if (r.ok) big.setEmbedding(r.save.id, new Float32Array(3072).fill(i), 'h')
    }
  })()
  big.embeddings()
  const started = performance.now()
  expect(big.embeddings()).toHaveLength(5000)
  expect(performance.now() - started).toBeLessThan(100)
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
    status: 'processing',
    caption: null,
    durationSeconds: null,
    screenshotPath: null,
    extractedText: null,
    imageDescription: null,
    summary: null,
    tags: [],
    done: false,
    createdAt: '2026-11-14T09:00:00.000Z',
    updatedAt: '2026-11-14T09:00:00.000Z'
  })
  expect(r.save.id).toMatch(/^[0-9a-f-]{36}$/)
  expect(repo.get(r.save.id)).toEqual(r.save)
})

test('applyExtraction stores understanding fields and keeps the rest', () => {
  const r = repo.createLink({ url: 'https://example.com/a', note: 'pasta' })
  if (!r.ok) throw new Error('expected ok')
  repo.applyExtraction(r.save.id, {
    title: 'A',
    summary: 'A quick pasta.',
    tags: ['pasta', 'dinner']
  })
  repo.applyExtraction(r.save.id, { extractedText: 'Step 1' })
  expect(repo.get(r.save.id)).toMatchObject({
    title: 'A',
    summary: 'A quick pasta.',
    tags: ['pasta', 'dinner'],
    extractedText: 'Step 1',
    imageDescription: null
  })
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

test('applyExtraction overwrites given fields and keeps the rest', () => {
  const r = repo.createLink({ url: 'https://example.com/a', note: 'mine' })
  if (!r.ok) throw new Error('expected ok')
  repo.applyExtraction(r.save.id, { title: 'A', caption: 'first' })
  repo.applyExtraction(r.save.id, { caption: 'second', durationSeconds: 213 })
  expect(repo.get(r.save.id)).toMatchObject({
    title: 'A',
    caption: 'second',
    durationSeconds: 213,
    note: 'mine'
  })
})

test('setStatus changes the status', () => {
  const r = repo.createLink({ url: 'https://example.com/a', note: '' })
  if (!r.ok) throw new Error('expected ok')
  repo.setStatus(r.save.id, 'partial')
  expect(repo.get(r.save.id)?.status).toBe('partial')
})

test('createScreenshot without a link makes a screenshot save', () => {
  const r = repo.createScreenshot({ url: '', note: 'menu', screenshotPath: 'screenshots/x.png' })
  if (!r.ok) throw new Error('expected ok')
  expect(r.duplicate).toBe(false)
  expect(r.save).toMatchObject({
    kind: 'screenshot',
    url: null,
    platform: 'other',
    note: 'menu',
    screenshotPath: 'screenshots/x.png',
    status: 'processing'
  })
})

test('createScreenshot with a new link stores the link and platform', () => {
  const r = repo.createScreenshot({
    url: 'https://www.instagram.com/p/abc/',
    note: '',
    screenshotPath: 'screenshots/x.png'
  })
  if (!r.ok) throw new Error('expected ok')
  expect(r.save).toMatchObject({ kind: 'screenshot', platform: 'instagram' })
  const again = repo.createLink({ url: 'https://instagram.com/p/abc', note: '' })
  if (!again.ok) throw new Error('expected ok')
  expect(again.duplicate).toBe(true)
})

test('createScreenshot attaches to an existing save that has none', () => {
  const first = repo.createLink({ url: 'https://www.instagram.com/reels/Dftx2QjvrQA/', note: '' })
  const shot = repo.createScreenshot({
    url: 'https://instagram.com/reels/Dftx2QjvrQA',
    note: 'adobo',
    screenshotPath: 'screenshots/y.png'
  })
  if (!first.ok || !shot.ok) throw new Error('expected ok')
  expect(shot).toMatchObject({ duplicate: true, attached: true })
  expect(repo.get(first.save.id)).toMatchObject({
    screenshotPath: 'screenshots/y.png',
    note: 'adobo'
  })
  expect(repo.list()).toHaveLength(1)
})

test('createScreenshot does not replace an existing screenshot', () => {
  const first = repo.createScreenshot({
    url: 'https://example.com/a',
    note: '',
    screenshotPath: 'screenshots/1.png'
  })
  const second = repo.createScreenshot({
    url: 'https://example.com/a',
    note: '',
    screenshotPath: 'screenshots/2.png'
  })
  if (!first.ok || !second.ok) throw new Error('expected ok')
  expect(second).toMatchObject({ duplicate: true, attached: false })
  expect(repo.get(first.save.id)?.screenshotPath).toBe('screenshots/1.png')
})

test('createScreenshot rejects an invalid link', () => {
  expect(
    repo.createScreenshot({ url: 'not a link', note: '', screenshotPath: 'screenshots/x.png' })
  ).toEqual({ ok: false, error: 'invalid_url' })
  expect(repo.list()).toEqual([])
})

function linkId(url = 'https://example.com/a', note = ''): string {
  const r = repo.createLink({ url, note })
  if (!r.ok) throw new Error('expected ok')
  return r.save.id
}

const matches = (word: string): unknown[] =>
  db.prepare('SELECT rowid FROM saves_fts WHERE saves_fts MATCH ?').all(word)

test('a typed title survives extraction', () => {
  const id = linkId()
  repo.applyExtraction(id, { title: 'Fetched' })
  expect(repo.edit(id, { title: '  Mine  ' })?.title).toBe('Mine')
  repo.applyExtraction(id, { title: 'Fetched again' })
  expect(repo.get(id)?.title).toBe('Mine')
})

test('clearing the typed title brings back the extracted one', () => {
  const id = linkId()
  repo.applyExtraction(id, { title: 'Fetched' })
  repo.edit(id, { title: 'Mine' })
  repo.applyExtraction(id, { title: 'Fetched again' })
  expect(repo.edit(id, { title: ' ' })?.title).toBe('Fetched again')
  repo.applyExtraction(id, { title: 'Third' })
  expect(repo.get(id)?.title).toBe('Third')
})

test('clearing a typed title with nothing extracted leaves no title', () => {
  const id = linkId()
  repo.edit(id, { title: 'Mine' })
  expect(repo.edit(id, { title: '' })?.title).toBeNull()
})

test('editing the note trims it and leaves the title alone', () => {
  const id = linkId()
  repo.applyExtraction(id, { title: 'Fetched' })
  expect(repo.edit(id, { note: ' grandma adobo \n' })).toMatchObject({
    note: 'grandma adobo',
    title: 'Fetched'
  })
})

test('editing finds the new title by keyword', () => {
  const id = linkId()
  repo.applyExtraction(id, { title: 'Fetched' })
  repo.edit(id, { title: 'Sinigang recipe' })
  expect(matches('sinigang')).toHaveLength(1)
  expect(matches('fetched')).toHaveLength(0)
})

test('edit and delete refuse an unknown save', () => {
  expect(repo.edit('nope', { title: 'x' })).toBeNull()
  expect(repo.delete('nope')).toBeNull()
})

test('delete removes the save from its plans and returns its images', () => {
  const shot = repo.createScreenshot({
    url: 'https://example.com/a',
    note: 'adobo',
    screenshotPath: 'screenshots/a.png'
  })
  if (!shot.ok) throw new Error('expected ok')
  const id = shot.save.id
  repo.applyExtraction(id, { thumbnailPath: `thumbnails/${id}.jpg` })
  db.prepare(
    `INSERT INTO plans (id, name, start_day, end_day, created_at, updated_at)
     VALUES ('p', 'Week', '2026-11-15', '2026-11-21', 'x', 'x')`
  ).run()
  db.prepare(
    `INSERT INTO plan_items (id, plan_id, save_id, day, position) VALUES ('i', 'p', ?, '2026-11-15', 0)`
  ).run(id)
  expect(repo.delete(id)?.sort()).toEqual(['screenshots/a.png', `thumbnails/${id}.jpg`])
  expect(repo.get(id)).toBeNull()
  expect(db.prepare('SELECT count(*) AS n FROM plan_items').get()).toEqual({ n: 0 })
  expect(matches('adobo')).toHaveLength(0)
  expect(repo.createLink({ url: 'https://example.com/a', note: '' })).toMatchObject({
    ok: true,
    duplicate: false
  })
})
