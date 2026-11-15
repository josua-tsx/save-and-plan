import { embedText, formatQuery, GEMINI_EMBED_MODEL } from '../ai/embed'
import { GeminiKeyRejected } from '../ai/gemini'
import type { KeyStore } from '../ai/keyStore'
import type { Fetcher } from '../extract/types'

export interface Embedded {
  id: string
  vector: Float32Array
}

const RRF_K = 60
// FR-14: an exact name from a note must not sink under meaning-only matches.
const PROTECTED_KEYWORD_HITS = 3
// Calibrated on a real library, 2026-11-15: right answers scored 0.63 to 0.71, and a query
// with no right answer topped out at 0.56. Keyword hits are kept whatever their score.
const MIN_SIMILARITY = 0.6
// A search waits on this, so it gives up long before the queue's 30 s.
const QUERY_TIMEOUT_MS = 3000
// The library reruns its query on every save change, so a failure must not mean a request each time.
const COOLDOWN_MS = 30_000

function norm(vector: Float32Array): number {
  let sum = 0
  for (let i = 0; i < vector.length; i++) sum += vector[i] * vector[i]
  return Math.sqrt(sum)
}

/** Cosine similarity, best first. Vectors of another length or no length are skipped. */
export function rankBySimilarity(
  query: Float32Array,
  saves: Embedded[],
  limit = 50
): { id: string; score: number }[] {
  const queryNorm = norm(query)
  if (queryNorm === 0) return []
  const scored: { id: string; score: number }[] = []
  for (const { id, vector } of saves) {
    if (vector.length !== query.length) continue
    const vectorNorm = norm(vector)
    if (vectorNorm === 0) continue
    let dot = 0
    for (let i = 0; i < vector.length; i++) dot += vector[i] * query[i]
    scored.push({ id, score: dot / (queryNorm * vectorNorm) })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
}

/**
 * Reciprocal rank fusion of both lists. The keyword list's top 3 stay above every save
 * found only by meaning.
 */
export function mergeRankings(
  keyword: string[],
  semantic: { id: string; score: number }[]
): string[] {
  const scores = new Map<string, number>()
  const add = (id: string, rank: number): void => {
    scores.set(id, (scores.get(id) ?? 0) + 1 / (RRF_K + rank + 1))
  }
  keyword.forEach(add)
  semantic.forEach(({ id }, rank) => add(id, rank))
  const fused = [...scores.keys()].sort((a, b) => scores.get(b)! - scores.get(a)!)

  const inKeyword = new Set(keyword)
  const waiting = new Set(keyword.slice(0, PROTECTED_KEYWORD_HITS))
  const merged: string[] = []
  const held: string[] = []
  for (const id of fused) {
    if (waiting.size > 0 && !inKeyword.has(id)) {
      held.push(id)
      continue
    }
    merged.push(id)
    waiting.delete(id)
    if (waiting.size === 0) merged.push(...held.splice(0))
  }
  return [...merged, ...held]
}

export function createSearch(deps: {
  keyword: { search(query: string): string[] }
  saves: { embeddings(): Embedded[] }
  keys: KeyStore
  fetch: Fetcher
  onTiming?: (rankMs: number) => void
  now?: () => number
}): { search(query: string): Promise<string[]> } {
  const { keyword, saves, keys, fetch, onTiming, now = Date.now } = deps
  let pausedUntil = 0
  // The library reruns its query whenever a save changes, so the last vector is kept.
  let last: { text: string; vector: Float32Array } | null = null
  return {
    async search(query) {
      const keywordIds = keyword.search(query)
      const key = keys.get()
      if (!query.trim() || !key) return keywordIds
      const stored = saves.embeddings()
      if (stored.length === 0) return keywordIds
      const text = formatQuery(query.trim())
      if (last?.text !== text && now() < pausedUntil) return keywordIds
      let vector: Float32Array
      try {
        vector =
          last?.text === text
            ? last.vector
            : await embedText({
                key,
                model: GEMINI_EMBED_MODEL,
                text,
                fetch,
                timeoutMs: QUERY_TIMEOUT_MS
              })
        last = { text, vector }
      } catch (error) {
        // FR-15: offline, slow or refused, search still answers with keywords.
        if (error instanceof GeminiKeyRejected) keys.markRejected()
        pausedUntil = now() + COOLDOWN_MS
        return keywordIds
      }
      const started = performance.now()
      const ranked = rankBySimilarity(vector, stored).filter((r) => r.score >= MIN_SIMILARITY)
      const merged = mergeRankings(keywordIds, ranked)
      onTiming?.(performance.now() - started)
      return merged
    }
  }
}
