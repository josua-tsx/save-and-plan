import type Database from 'better-sqlite3'
import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createFoldersRepo, type FoldersRepo } from './folders'
import { createSavesRepo, type SavesRepo } from './saves'

let db: Database.Database
let saves: SavesRepo
let folders: FoldersRepo

beforeEach(() => {
  db = openDatabase(':memory:')
  saves = createSavesRepo(db)
  folders = createFoldersRepo(db)
})

function saveId(n: number): string {
  const r = saves.createLink({ url: `https://example.com/${n}`, note: '' })
  if (!r.ok) throw new Error('expected ok')
  return r.save.id
}

function folderId(name: string): string {
  const r = folders.create(name)
  if (!r.ok) throw new Error(`could not create ${name}`)
  return r.folder.id
}

test('creates folders and lists them by name ignoring case', () => {
  folderId('recipes')
  folderId('  Tutorials  ')
  folderId('Art')
  expect(folders.list().map((f) => f.name)).toEqual(['Art', 'recipes', 'Tutorials'])
})

test('names are unique ignoring case', () => {
  folderId('Recipes')
  expect(folders.create('RECIPES')).toEqual({ ok: false, error: 'taken' })
  expect(folders.create(' recipes ')).toEqual({ ok: false, error: 'taken' })
})

test('names must be 1 to 50 characters', () => {
  expect(folders.create('   ')).toEqual({ ok: false, error: 'invalid' })
  expect(folders.create('x'.repeat(51))).toEqual({ ok: false, error: 'invalid' })
  expect(folders.create('x'.repeat(50)).ok).toBe(true)
})

test('rename to the same name in another case', () => {
  const id = folderId('Recipes')
  expect(folders.rename(id, 'recipes')).toMatchObject({ ok: true, folder: { name: 'recipes' } })
})

test('rename refuses a taken name and an unknown folder', () => {
  const id = folderId('Recipes')
  folderId('Tutorials')
  expect(folders.rename(id, 'tutorials')).toEqual({ ok: false, error: 'taken' })
  expect(folders.rename('nope', 'Fine')).toEqual({ ok: false, error: 'invalid' })
  expect(folders.get(id)?.name).toBe('Recipes')
})

test('a save can be in several folders', () => {
  const recipes = folderId('Recipes')
  const tutorials = folderId('Tutorials')
  const [a, b] = [saveId(1), saveId(2)]
  expect(folders.add(recipes, [a, b])).toBe(true)
  expect(folders.add(tutorials, [a])).toBe(true)
  expect(saves.get(a)?.folderIds.sort()).toEqual([recipes, tutorials].sort())
  expect(saves.get(b)?.folderIds).toEqual([recipes])
  expect(folders.remove(recipes, a)).toBe(true)
  expect(saves.get(a)?.folderIds).toEqual([tutorials])
  expect(folders.remove(recipes, a)).toBe(false)
})

test('filing twice keeps one row', () => {
  const recipes = folderId('Recipes')
  const a = saveId(1)
  folders.add(recipes, [a])
  folders.add(recipes, [a, a])
  expect(db.prepare('SELECT count(*) AS n FROM folder_saves').get()).toEqual({ n: 1 })
})

test('filing skips unknown saves and refuses an unknown folder', () => {
  const recipes = folderId('Recipes')
  const a = saveId(1)
  expect(folders.add(recipes, [a, 'nope'])).toBe(true)
  expect(saves.get(a)?.folderIds).toEqual([recipes])
  expect(folders.add('nope', [a])).toBe(false)
})

test('deleting a save clears its filings', () => {
  const recipes = folderId('Recipes')
  const a = saveId(1)
  folders.add(recipes, [a])
  saves.delete(a)
  expect(db.prepare('SELECT count(*) AS n FROM folder_saves').get()).toEqual({ n: 0 })
})

test('deleting a folder keeps its saves', () => {
  const recipes = folderId('Recipes')
  const a = saveId(1)
  folders.add(recipes, [a])
  expect(folders.delete(recipes)).toBe(true)
  expect(folders.list()).toEqual([])
  expect(saves.get(a)?.folderIds).toEqual([])
  expect(folders.delete(recipes)).toBe(false)
})
