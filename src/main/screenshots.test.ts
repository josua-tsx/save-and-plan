import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { openDatabase } from './db/database'
import { createSavesRepo, type SavesRepo } from './db/saves'
import { saveScreenshot } from './screenshots'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const URL = 'https://www.instagram.com/reel/abc/'

let saves: SavesRepo
let mediaRoot: string
let enqueue: ReturnType<typeof vi.fn<(id: string) => void>>
beforeEach(() => {
  saves = createSavesRepo(openDatabase(':memory:'))
  mediaRoot = mkdtempSync(join(tmpdir(), 'sap-shots-'))
  enqueue = vi.fn<(id: string) => void>()
})

const save = (input: {
  image: unknown
  url?: string
  note?: string
}): ReturnType<typeof saveScreenshot> =>
  saveScreenshot({ saves, mediaRoot, enqueue }, { url: '', note: '', ...input })
const files = (): string[] => {
  try {
    return readdirSync(join(mediaRoot, 'screenshots'))
  } catch {
    return []
  }
}

test('saves a screenshot alone and queues it', () => {
  const result = save({ image: PNG, note: 'look' })
  expect(result).toMatchObject({ ok: true, duplicate: false })
  if (!result.ok) return
  expect(result.save.screenshotPath).toMatch(/^screenshots\/.+\.png$/)
  expect(enqueue).toHaveBeenCalledWith(result.save.id)
  expect(files()).toHaveLength(1)
})

test('rejects bytes that are not an image', () => {
  expect(save({ image: 'not bytes' })).toEqual({ ok: false, error: 'invalid_image' })
  expect(save({ image: new TextEncoder().encode('<svg/>') })).toEqual({
    ok: false,
    error: 'invalid_image'
  })
  expect(files()).toEqual([])
})

test('rejects a bad link before writing anything', () => {
  expect(save({ image: PNG, url: 'not a link' })).toEqual({ ok: false, error: 'invalid_url' })
  expect(files()).toEqual([])
  expect(enqueue).not.toHaveBeenCalled()
})

test('attaches to an existing save without a screenshot and requeues it', () => {
  const link = saves.createLink({ url: URL, note: '' })
  if (!link.ok) throw new Error('could not save')
  const result = save({ image: PNG, url: URL })
  expect(result).toMatchObject({ ok: true, duplicate: true, attached: true })
  expect(saves.get(link.save.id)?.screenshotPath).toMatch(/^screenshots\//)
  expect(enqueue).toHaveBeenCalledWith(link.save.id)
  expect(files()).toHaveLength(1)
})

test('a duplicate that already has a screenshot leaves no new file', () => {
  save({ image: PNG, url: URL })
  enqueue.mockClear()
  const result = save({ image: PNG, url: URL })
  expect(result).toMatchObject({ ok: true, duplicate: true, attached: false })
  expect(enqueue).not.toHaveBeenCalled()
  expect(files()).toHaveLength(1)
})
