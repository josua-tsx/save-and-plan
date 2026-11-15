import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import type { Step } from '../jobs/queue'
import { createExtractStep } from './step'
import { fakeResponse } from './testing'
import type { Extraction, Extractor, Fetcher, PageRenderer } from './types'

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

test('a save deleted during extraction leaves no thumbnail', async () => {
  const save = linkSave('https://www.pinterest.com/pin/2/')
  const deletingFetch: Fetcher = vi.fn(async () => {
    saves.delete(save.id)
    return fakeResponse(JPEG, { contentType: 'image/jpeg' })
  })
  const step = createExtractStep({
    fetch: deletingFetch,
    saves,
    mediaRoot,
    extractors: {
      youtube: returning({}),
      instagram: returning({}),
      generic: returning({ title: 'Pin', imageUrl: 'https://i.pinimg.com/a.jpg' })
    }
  })
  expect(await step(save)).toBe('done')
  expect(deletingFetch).toHaveBeenCalledOnce()
  expect(existsSync(join(mediaRoot, `thumbnails/${save.id}.jpg`))).toBe(false)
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

describe('the rendered-page fallback', () => {
  const page = (html: string, screenshot: Uint8Array | null = JPEG): PageRenderer =>
    vi.fn(async (url: string) => ({ html, finalUrl: url, screenshot }))
  const stepWith = (generic: Extractor, render: PageRenderer, fetch = imageFetch): Step =>
    createExtractStep({
      fetch,
      saves,
      mediaRoot,
      render,
      extractors: { youtube: returning({}), instagram: returning({}), generic }
    })

  test('a page with an image is not rendered', async () => {
    const render = page('')
    const step = stepWith(returning({ title: 'T', imageUrl: 'https://example.com/a.jpg' }), render)
    await step(linkSave('https://example.com/'))
    expect(render).not.toHaveBeenCalled()
  })

  test('a blocked page uses the rendered tags and image', async () => {
    const render = page(
      '<meta property="og:title" content="Shot"><meta property="og:image" content="/shot.jpg">'
    )
    const save = linkSave('https://dribbble.com/shots/1')
    expect(await stepWith(returning({}), render)(save)).toBe('done')
    expect(imageFetch).toHaveBeenCalledWith('https://dribbble.com/shot.jpg', expect.anything())
    expect(saves.get(save.id)).toMatchObject({
      title: 'Shot',
      thumbnailPath: `thumbnails/${save.id}.jpg`
    })
  })

  test('a page with no image gets its screenshot, and keeps the fetched title', async () => {
    const render = page('<title>Rendered</title>')
    const save = linkSave('https://example.com/')
    expect(await stepWith(returning({ title: 'Fetched' }), render)(save)).toBe('done')
    expect(saves.get(save.id)).toMatchObject({
      title: 'Fetched',
      thumbnailPath: `thumbnails/${save.id}.jpg`
    })
  })

  test('a failed render keeps the fetched fields', async () => {
    const render: PageRenderer = vi.fn(async () => null)
    const save = linkSave('https://example.com/')
    expect(await stepWith(returning({ title: 'Fetched' }), render)(save)).toBe('done')
    expect(saves.get(save.id)).toMatchObject({ title: 'Fetched', thumbnailPath: null })
  })

  test('a page the fetch found gone, private, or not html is not rendered', async () => {
    const render = page('<title>404 Not Found</title>')
    const save = linkSave('https://example.com/gone')
    expect(await stepWith(returning({ noPage: true }), render)(save)).toBe('empty')
    expect(render).not.toHaveBeenCalled()
  })

  test('youtube, instagram, and screenshot saves are never rendered', async () => {
    const render = page('')
    const step = stepWith(returning({}), render)
    await step(linkSave('https://www.youtube.com/watch?v=abc'))
    await step(linkSave('https://www.instagram.com/reel/abc/'))
    const shot = saves.createScreenshot({
      url: 'https://example.com/x',
      note: '',
      screenshotPath: 'screenshots/a.png'
    })
    if (!shot.ok) throw new Error('could not save')
    await step(shot.save)
    expect(render).not.toHaveBeenCalled()
  })
})
