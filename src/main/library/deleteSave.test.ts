import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import { deleteSave } from './deleteSave'

let saves: SavesRepo
let mediaRoot: string
beforeEach(() => {
  saves = createSavesRepo(openDatabase(':memory:'))
  mediaRoot = mkdtempSync(join(tmpdir(), 'sap-delete-'))
})

function screenshotSave(write: boolean): { id: string; files: string[] } {
  const r = saves.createScreenshot({
    url: 'https://example.com/a',
    note: '',
    screenshotPath: 'screenshots/a.png'
  })
  if (!r.ok) throw new Error('expected ok')
  const id = r.save.id
  saves.applyExtraction(id, { thumbnailPath: `thumbnails/${id}.jpg` })
  const files = ['screenshots/a.png', `thumbnails/${id}.jpg`].map((path) => join(mediaRoot, path))
  if (write) {
    for (const file of files) {
      mkdirSync(join(file, '..'), { recursive: true })
      writeFileSync(file, 'x')
    }
  }
  return { id, files }
}

test('deletes the row and its files', () => {
  const { id, files } = screenshotSave(true)
  expect(deleteSave({ saves, mediaRoot }, id)).toBe(true)
  expect(saves.get(id)).toBeNull()
  for (const file of files) expect(existsSync(file)).toBe(false)
})

test('a missing file does not fail the delete', () => {
  const { id } = screenshotSave(false)
  expect(deleteSave({ saves, mediaRoot }, id)).toBe(true)
  expect(saves.get(id)).toBeNull()
})

test('an unknown save deletes nothing', () => {
  expect(deleteSave({ saves, mediaRoot }, 'nope')).toBe(false)
})
