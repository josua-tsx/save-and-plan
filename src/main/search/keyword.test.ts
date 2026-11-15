import type Database from 'better-sqlite3'
import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SaveFields, type SavesRepo } from '../db/saves'
import { createKeywordSearch, toMatchQuery } from './keyword'

let db: Database.Database
let saves: SavesRepo
let search: (query: string) => string[]

beforeEach(() => {
  db = openDatabase(':memory:')
  saves = createSavesRepo(db)
  const keyword = createKeywordSearch(db)
  search = (query) => keyword.search(query)
})

function add(note: string, fields: SaveFields = {}): string {
  const r = saves.createLink({ url: `https://example.com/${Math.random()}`, note })
  if (!r.ok) throw new Error('could not save')
  saves.applyExtraction(r.save.id, fields)
  return r.save.id
}

test('finds a save by its note', () => {
  const id = add('try this garlic pasta')
  add('a design tool')
  expect(search('garlic')).toEqual([id])
})

test('finds a save by its tags', () => {
  const id = add('', { title: 'Dinner idea', tags: ['weeknight', 'pasta'] })
  expect(search('weeknight')).toEqual([id])
})

test('finds a save by the text read from its image', () => {
  const id = add('', { extractedText: 'Taste doesn’t survive a context window' })
  expect(search('context window')).toEqual([id])
})

test('an exact tool name from a note comes first', () => {
  add('', { caption: 'auto captions for reels, captions everywhere, captions' })
  add('', { summary: 'A guide to captions and subtitles.' })
  const capcut = add('CapCut auto captions')
  expect(search('capcut')[0]).toBe(capcut)
  expect(search('capcut captions')[0]).toBe(capcut)
})

test('the whole phrase ranks first', () => {
  add('', { title: 'highlight reel', caption: 'words words words, someone talks a lot' })
  const phrase = add('', { caption: 'subtitles that highlight words as someone talks' })
  expect(search('highlight words')[0]).toBe(phrase)
})

test('the last word matches as a prefix', () => {
  const id = add('', { title: 'Figma tips' })
  expect(search('figm')).toEqual([id])
})

test("accents and case don't matter", () => {
  const cafe = add('Café near the office')
  const figma = add('', { title: 'Figma' })
  expect(search('cafe')).toEqual([cafe])
  expect(search('FIGMA')).toEqual([figma])
})

test('finds text added after saving', () => {
  const id = add('')
  expect(search('adobo')).toEqual([])
  saves.applyExtraction(id, { summary: 'A chicken adobo recipe.' })
  expect(search('adobo')).toEqual([id])
})

test('queries with syntax characters are safe', () => {
  add('a b c "quoted" star*')
  for (const query of ['', '   ', '?!', '"', '*', 'NEAR(', 'a:b -c', '🍝', 'AND OR NOT']) {
    expect(() => search(query)).not.toThrow()
    expect(Array.isArray(search(query))).toBe(true)
  }
  expect(search('')).toEqual([])
  expect(search('?!')).toEqual([])
})

test('toMatchQuery drops common words and quotes the rest', () => {
  expect(toMatchQuery('subtitles that highlight wor')).toBe('"subtitles" OR "highlight" OR "wor"*')
  expect(toMatchQuery('the and of')).toBeNull()
  expect(toMatchQuery('  ')).toBeNull()
  expect(toMatchQuery('say "hi"')).toBe('"say" OR "hi"*')
})

test('searches 5000 saves quickly', () => {
  const insert = db.transaction(() => {
    for (let i = 0; i < 5000; i++) {
      add(`note ${i} about ${i % 7 === 0 ? 'pasta dinner' : 'design tools'}`, {
        summary: `Summary number ${i} with some words to index.`
      })
    }
  })
  insert()
  const started = performance.now()
  const results = search('pasta dinner')
  expect(performance.now() - started).toBeLessThan(100)
  expect(results.length).toBeGreaterThan(0)
})
