import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Save } from '@shared/types'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import type { Fetcher } from '../extract/types'
import { createEmbedStep, embedText, formatQuery } from './embed'
import { GeminiKeyRejected } from './gemini'
import type { KeyStore } from './keyStore'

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

const vectorReply = (values: number[]): Fetcher =>
  vi.fn<Fetcher>(async () => new Response(JSON.stringify({ embedding: { values } })))

describe('embedText', () => {
  it('sends the text and returns the vector', async () => {
    const fetch = vectorReply([0.5, -0.25, 1])
    const vector = await embedText({ key: 'k', model: 'm', text: 'hello', fetch })
    expect([...vector]).toEqual([0.5, -0.25, 1])
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/m:embedContent')
    expect(JSON.parse(String(init?.body))).toEqual({ content: { parts: [{ text: 'hello' }] } })
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('k')
  })

  it('a refused key throws GeminiKeyRejected', async () => {
    const fetch: Fetcher = async () => new Response('{}', { status: 403 })
    await expect(embedText({ key: 'k', model: 'm', text: 'x', fetch })).rejects.toBeInstanceOf(
      GeminiKeyRejected
    )
  })

  it('an answer without numbers throws', async () => {
    const fetch: Fetcher = async () => new Response('{}')
    await expect(embedText({ key: 'k', model: 'm', text: 'x', fetch })).rejects.toThrow(
      'Gemini returned no embedding'
    )
  })

  it('formats a query as a search', () => {
    expect(formatQuery('pasta dinner')).toBe('task: search result | query: pasta dinner')
  })
})

describe('the embed step', () => {
  let saves: SavesRepo
  beforeEach(() => {
    saves = createSavesRepo(openDatabase(':memory:'))
  })

  const linkSave = (note = 'captions follow the speaker'): Save => {
    const r = saves.createLink({ url: 'https://example.com/a', note })
    if (!r.ok) throw new Error('could not save')
    return r.save
  }

  it('stores the vector and hash', async () => {
    const fetch = vectorReply([1, 2, 3])
    const step = createEmbedStep({ keys: keyStore('k'), fetch, saves })
    const save = linkSave()
    expect(await step(save)).toBe('done')
    expect(saves.embeddings().map((e) => ({ id: e.id, vector: [...e.vector] }))).toEqual([
      { id: save.id, vector: [1, 2, 3] }
    ])
    const sent = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))
    expect(sent.content.parts[0].text).toBe('title: none | text: Note: captions follow the speaker')
  })

  it('unchanged text makes no request', async () => {
    const save = linkSave()
    await createEmbedStep({ keys: keyStore('k'), fetch: vectorReply([1]), saves })(save)
    const fetch = vectorReply([2])
    expect(await createEmbedStep({ keys: keyStore('k'), fetch, saves })(saves.get(save.id)!)).toBe(
      'done'
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('changed text embeds again', async () => {
    const save = linkSave()
    await createEmbedStep({ keys: keyStore('k'), fetch: vectorReply([1]), saves })(save)
    saves.applyExtraction(save.id, { summary: 'New summary.' })
    const fetch = vectorReply([2])
    await createEmbedStep({ keys: keyStore('k'), fetch, saves })(saves.get(save.id)!)
    expect(fetch).toHaveBeenCalledOnce()
    expect([...saves.embeddings()[0].vector]).toEqual([2])
  })

  it('no key is done, so the save is not marked partial', async () => {
    const fetch = vi.fn<Fetcher>()
    const step = createEmbedStep({ keys: keyStore(null), fetch, saves })
    expect(await step(linkSave())).toBe('done')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('no text is empty and makes no request', async () => {
    const fetch = vi.fn<Fetcher>()
    const step = createEmbedStep({ keys: keyStore('k'), fetch, saves })
    expect(await step(linkSave(''))).toBe('empty')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a rejected key marks the store and is empty', async () => {
    const keys = keyStore('k')
    const fetch: Fetcher = async () => new Response('{}', { status: 401 })
    expect(await createEmbedStep({ keys, fetch, saves })(linkSave())).toBe('empty')
    expect(keys.rejected).toBe(true)
  })
})

describe('stored embeddings', () => {
  it('embeddings round-trip through the blob', () => {
    const saves = createSavesRepo(openDatabase(':memory:'))
    const r = saves.createLink({ url: 'https://example.com/a', note: 'x' })
    if (!r.ok) throw new Error('could not save')
    const vector = new Float32Array([0.1, -2.5, 3e-8, 1])
    saves.setEmbedding(r.save.id, vector, 'h1')
    const [stored] = saves.embeddings()
    expect(stored.id).toBe(r.save.id)
    expect(stored.vector).toEqual(vector)
    expect(saves.embeddingHash(r.save.id)).toBe('h1')
    expect(saves.embeddingHash('missing')).toBeNull()
  })
})
