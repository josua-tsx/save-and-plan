import { describe, expect, it, vi } from 'vitest'
import type { Fetcher } from '../extract/types'
import type { KeyStore } from '../ai/keyStore'
import { createSearch, mergeRankings, rankBySimilarity } from './semantic'

const v = (...values: number[]): Float32Array => Float32Array.from(values)

function keyStore(key: string | null): KeyStore {
  return {
    get: () => key,
    set: () => {},
    clear: () => {},
    markRejected: () => {},
    state: () => ({ set: key !== null, rejected: false })
  }
}

describe('rankBySimilarity', () => {
  it('orders by cosine', () => {
    const ranked = rankBySimilarity(v(1, 0), [
      { id: 'away', vector: v(-1, 0) },
      { id: 'same', vector: v(3, 0) },
      { id: 'side', vector: v(1, 1) },
      { id: 'other-size', vector: v(1, 0, 0) },
      { id: 'zero', vector: v(0, 0) }
    ])
    expect(ranked.map((r) => r.id)).toEqual(['same', 'side', 'away'])
    expect(ranked[0].score).toBeCloseTo(1)
    expect(ranked[1].score).toBeCloseTo(Math.SQRT1_2)
  })

  it('keeps the best ones up to the limit', () => {
    const saves = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, vector: v(i, 10) }))
    expect(rankBySimilarity(v(1, 0), saves, 3).map((r) => r.id)).toEqual(['s9', 's8', 's7'])
  })
})

describe('mergeRankings', () => {
  it('fuses both lists', () => {
    const semantic = [
      { id: 'both', score: 0.9 },
      { id: 'meaning', score: 0.8 }
    ]
    // "both" ranks well in each list, so it beats the top keyword-only hit.
    expect(mergeRankings(['words', 'both'], semantic)).toEqual(['both', 'words', 'meaning'])
  })

  it('a top keyword hit stays above semantic-only results', () => {
    const semantic = ['m1', 'm2', 'm3', 'm4', 'kw3'].map((id, i) => ({ id, score: 1 - i / 10 }))
    const merged = mergeRankings(['kw1', 'kw2', 'kw3', 'kw4'], semantic)
    const last = Math.max(...['kw1', 'kw2', 'kw3'].map((id) => merged.indexOf(id)))
    for (const id of ['m1', 'm2', 'm3', 'm4']) expect(merged.indexOf(id)).toBeGreaterThan(last)
    expect(merged).toHaveLength(8)
  })

  it('no semantic list keeps the keyword order', () => {
    expect(mergeRankings(['a', 'b', 'c', 'd'], [])).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('createSearch', () => {
  const stored = [
    { id: 'meaning', vector: v(1, 0) },
    { id: 'words', vector: v(0, 1) }
  ]
  const deps = (overrides: {
    key?: string | null
    fetch?: Fetcher
    stored?: typeof stored
  }): Parameters<typeof createSearch>[0] => ({
    keyword: { search: () => ['words'] },
    saves: { embeddings: () => overrides.stored ?? stored },
    keys: keyStore(overrides.key === undefined ? 'k' : overrides.key),
    fetch:
      overrides.fetch ??
      vi.fn<Fetcher>(async () => new Response(JSON.stringify({ embedding: { values: [1, 0] } })))
  })

  it('merges meaning with keywords', async () => {
    const fetch = vi.fn<Fetcher>(
      async () => new Response(JSON.stringify({ embedding: { values: [1, 0] } }))
    )
    const search = createSearch(deps({ fetch }))
    expect(await search.search('captions follow the speaker')).toEqual(['words', 'meaning'])
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body))
    expect(body.content.parts[0].text).toBe(
      'task: search result | query: captions follow the speaker'
    )
  })

  it('weak meaning-only matches are dropped', async () => {
    const search = createSearch(
      deps({
        stored: [
          { id: 'close', vector: v(0.8, 0.6) },
          { id: 'weak', vector: v(0.5, 0.866) },
          { id: 'words', vector: v(0, 1) }
        ]
      })
    )
    expect(await search.search('x')).toEqual(['words', 'close'])
  })

  it('the same query embeds once', async () => {
    const fetch = vi.fn<Fetcher>(
      async () => new Response(JSON.stringify({ embedding: { values: [1, 0] } }))
    )
    const search = createSearch(deps({ fetch }))
    await search.search('pasta')
    await search.search(' pasta ')
    expect(fetch).toHaveBeenCalledOnce()
    await search.search('pasta dinner')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('a failed query embedding pauses requests for 30 s', async () => {
    let clock = 0
    const fetch = vi.fn<Fetcher>(async () => new Response('{}', { status: 429 }))
    const search = createSearch({ ...deps({ fetch }), now: () => clock })
    expect(await search.search('a')).toEqual(['words'])
    clock = 29_000
    expect(await search.search('b')).toEqual(['words'])
    expect(fetch).toHaveBeenCalledOnce()
    clock = 31_000
    await search.search('c')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('ranks 5000 saves quickly', async () => {
    const random = (): Float32Array =>
      Float32Array.from({ length: 3072 }, () => Math.random() - 0.5)
    const many = Array.from({ length: 5000 }, (_, i) => ({ id: `s${i}`, vector: random() }))
    const query = random()
    const fetch: Fetcher = async () =>
      new Response(JSON.stringify({ embedding: { values: [...query] } }))
    const search = createSearch(deps({ fetch, stored: many }))
    await search.search('warm up')
    const started = performance.now()
    await search.search('warm up')
    expect(performance.now() - started).toBeLessThan(200)
  })

  it('offline falls back to keywords', async () => {
    const fetch: Fetcher = async () => {
      throw new TypeError('fetch failed')
    }
    expect(await createSearch(deps({ fetch })).search('x')).toEqual(['words'])
  })

  it('no key falls back to keywords', async () => {
    const fetch = vi.fn<Fetcher>()
    expect(await createSearch(deps({ key: null, fetch })).search('x')).toEqual(['words'])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('no stored embeddings skips the request', async () => {
    const fetch = vi.fn<Fetcher>()
    expect(await createSearch(deps({ fetch, stored: [] })).search('x')).toEqual(['words'])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('an empty query makes no request', async () => {
    const fetch = vi.fn<Fetcher>()
    const search = createSearch({ ...deps({ fetch }), keyword: { search: () => [] } })
    expect(await search.search('   ')).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })
})
