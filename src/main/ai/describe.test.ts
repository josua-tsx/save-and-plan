import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Save } from '@shared/types'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import type { Fetcher } from '../extract/types'
import { createDescribeStep, type PrepareImage } from './describe'
import type { KeyStore } from './keyStore'

const ROOT = '/media'

function keyStore(key: string | null): KeyStore & { rejected: boolean } {
  const store = {
    rejected: false,
    get: () => key,
    set: () => {},
    clear: () => {},
    markRejected: () => {
      store.rejected = true
    },
    state: () => ({ set: key !== null, rejected: store.rejected })
  }
  return store
}

const prepare: PrepareImage = () => ({ bytes: new Uint8Array([9]), mimeType: 'image/jpeg' })

const reply = (status: number, body: unknown): Fetcher =>
  vi.fn<Fetcher>(async () => new Response(JSON.stringify(body), { status }))

describe('the describe step', () => {
  let saves: SavesRepo
  beforeEach(() => {
    saves = createSavesRepo(openDatabase(':memory:'))
  })

  const screenshotSave = (): Save => {
    const r = saves.createScreenshot({ url: '', note: '', screenshotPath: 'screenshots/a.png' })
    if (!r.ok) throw new Error('could not save')
    return r.save
  }

  it('no image is done and makes no request', async () => {
    const fetch = vi.fn<Fetcher>()
    const r = saves.createLink({ url: 'https://example.com/a', note: '' })
    if (!r.ok) throw new Error('could not save')
    const step = createDescribeStep({ keys: keyStore('k'), prepare, fetch, saves, mediaRoot: ROOT })
    expect(await step(r.save)).toBe('done')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('no key is empty and makes no request', async () => {
    const fetch = vi.fn<Fetcher>()
    const step = createDescribeStep({
      keys: keyStore(null),
      prepare,
      fetch,
      saves,
      mediaRoot: ROOT
    })
    expect(await step(screenshotSave())).toBe('empty')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('an image that will not prepare is empty', async () => {
    const fetch = vi.fn<Fetcher>()
    const step = createDescribeStep({
      keys: keyStore('k'),
      prepare: () => null,
      fetch,
      saves,
      mediaRoot: ROOT
    })
    expect(await step(screenshotSave())).toBe('empty')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a rejected key marks the store and is empty', async () => {
    const keys = keyStore('k')
    const step = createDescribeStep({
      keys,
      prepare,
      fetch: reply(401, {}),
      saves,
      mediaRoot: ROOT
    })
    expect(await step(screenshotSave())).toBe('empty')
    expect(keys.rejected).toBe(true)
  })

  it('stores the description, cut to 1,000 characters', async () => {
    const seen: string[] = []
    const step = createDescribeStep({
      keys: keyStore('k'),
      prepare: (path) => {
        seen.push(path)
        return { bytes: new Uint8Array([9]), mimeType: 'image/jpeg' }
      },
      fetch: reply(200, { candidates: [{ content: { parts: [{ text: 'x'.repeat(1200) }] } }] }),
      saves,
      mediaRoot: ROOT
    })
    const save = screenshotSave()
    expect(await step(save)).toBe('done')
    expect(seen).toEqual([join(ROOT, 'screenshots/a.png')])
    expect(saves.get(save.id)?.imageDescription).toHaveLength(1000)
  })

  it('a blocked answer is empty', async () => {
    const step = createDescribeStep({
      keys: keyStore('k'),
      prepare,
      fetch: reply(200, {}),
      saves,
      mediaRoot: ROOT
    })
    expect(await step(screenshotSave())).toBe('empty')
  })
})
