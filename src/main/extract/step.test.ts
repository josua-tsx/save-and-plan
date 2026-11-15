import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import { createExtractStep } from './step'
import { fakeResponse } from './testing'
import type { Extraction, Extractor, Fetcher } from './types'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])

let saves: SavesRepo
let mediaRoot: string
beforeEach(() => {
  saves = createSavesRepo(openDatabase(':memory:'))
  mediaRoot = mkdtempSync(join(tmpdir(), 'sap-step-'))
})

const imageFetch: Fetcher = vi.fn(async () => fakeResponse(JPEG, { contentType: 'image/jpeg' }))
const returning = (extraction: Extraction): Extractor => vi.fn(async () => extraction)

function linkSave(url: string): ReturnType<SavesRepo['get']> & object {
  const result = saves.createLink({ url, note: '' })
  if (!result.ok) throw new Error('could not save')
  return result.save
}

test('uses the youtube extractor for youtube saves', async () => {
  const youtube = returning({ title: 'Video' })
  const generic = returning({ title: 'Page' })
  const step = createExtractStep({
    fetch: imageFetch,
    saves,
    mediaRoot,
    extractors: { youtube, instagram: generic, generic }
  })
  await step(linkSave('https://www.youtube.com/watch?v=abc'))
  expect(youtube).toHaveBeenCalledOnce()
  expect(generic).not.toHaveBeenCalled()
})

test('stores fields and the thumbnail', async () => {
  const generic = returning({ title: 'Pin', imageUrl: 'https://i.pinimg.com/a.jpg' })
  const step = createExtractStep({
    fetch: imageFetch,
    saves,
    mediaRoot,
    extractors: { youtube: returning({}), instagram: returning({}), generic }
  })
  const save = linkSave('https://www.pinterest.com/pin/1/')
  expect(await step(save)).toBe('done')
  const stored = saves.get(save.id)!
  expect(stored.title).toBe('Pin')
  expect(stored.thumbnailPath).toBe(`thumbnails/${save.id}.jpg`)
})

test('nothing found is empty', async () => {
  const step = createExtractStep({
    fetch: imageFetch,
    saves,
    mediaRoot,
    extractors: {
      youtube: returning({}),
      instagram: returning({}),
      generic: returning({ author: 'only an author' })
    }
  })
  expect(await step(linkSave('https://www.instagram.com/p/x/'))).toBe('empty')
})

test('a screenshot save with nothing found is done', async () => {
  const step = createExtractStep({
    fetch: imageFetch,
    saves,
    mediaRoot,
    extractors: { youtube: returning({}), instagram: returning({}), generic: returning({}) }
  })
  const result = saves.createScreenshot({
    url: 'https://www.instagram.com/p/x/',
    note: '',
    screenshotPath: 'screenshots/a.png'
  })
  if (!result.ok) throw new Error('could not save')
  expect(await step(result.save)).toBe('done')
})

test('a save without a link is done and makes no request', async () => {
  const fetch: Fetcher = vi.fn()
  const generic = returning({})
  const step = createExtractStep({
    fetch,
    saves,
    mediaRoot,
    extractors: { youtube: generic, instagram: generic, generic }
  })
  const result = saves.createScreenshot({ url: '', note: '', screenshotPath: 'screenshots/a.png' })
  if (!result.ok) throw new Error('could not save')
  expect(await step(result.save)).toBe('done')
  expect(generic).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

test('an extractor throw propagates', async () => {
  const generic: Extractor = async () => {
    throw new Error('HTTP 503')
  }
  const step = createExtractStep({
    fetch: imageFetch,
    saves,
    mediaRoot,
    extractors: { youtube: generic, instagram: generic, generic }
  })
  await expect(step(linkSave('https://example.com/'))).rejects.toThrow('HTTP 503')
})

test('a failed image download still keeps the text fields', async () => {
  const notFound: Fetcher = async () => fakeResponse('', { status: 404 })
  const step = createExtractStep({
    fetch: notFound,
    saves,
    mediaRoot,
    extractors: {
      youtube: returning({}),
      instagram: returning({}),
      generic: returning({ title: 'Page', imageUrl: 'https://example.com/a.jpg' })
    }
  })
  const save = linkSave('https://example.com/')
  expect(await step(save)).toBe('done')
  expect(saves.get(save.id)).toMatchObject({ title: 'Page', thumbnailPath: null })
})

test('uses the instagram extractor for instagram saves', async () => {
  const instagram = returning({ caption: 'Reel' })
  const generic = returning({})
  const step = createExtractStep({
    fetch: imageFetch,
    saves,
    mediaRoot,
    extractors: { youtube: generic, instagram, generic }
  })
  await step(linkSave('https://www.instagram.com/reels/abc/'))
  expect(instagram).toHaveBeenCalledOnce()
  expect(generic).not.toHaveBeenCalled()
})
