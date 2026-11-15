import { createHash } from 'node:crypto'
import type { SavesRepo } from '../db/saves'
import type { Fetcher } from '../extract/types'
import type { Step } from '../jobs/queue'
import { buildSearchText } from '../search/searchText'
import { GeminiKeyRejected, geminiPost } from './gemini'
import type { KeyStore } from './keyStore'

// Gate B, 2026-11-15: 3,072 numbers, about 0.5 s.
export const GEMINI_EMBED_MODEL = 'gemini-embedding-2'

interface EmbedResponse {
  embedding?: { values?: number[] }
}

// gemini-embedding-2 takes no task_type; the task is written into the text instead.
export const formatQuery = (query: string): string => `task: search result | query: ${query}`
const formatDocument = (title: string | null, text: string): string =>
  `title: ${title?.trim() || 'none'} | text: ${text}`

export async function embedText(deps: {
  key: string
  model: string
  text: string
  fetch: Fetcher
  timeoutMs?: number
}): Promise<Float32Array> {
  const { key, model, text, fetch, timeoutMs } = deps
  const json = (await geminiPost({
    key,
    path: `${model}:embedContent`,
    body: { content: { parts: [{ text }] } },
    fetch,
    timeoutMs
  })) as EmbedResponse
  const values = json.embedding?.values
  if (!values?.length) throw new Error('Gemini returned no embedding')
  return Float32Array.from(values)
}

export function createEmbedStep(deps: { keys: KeyStore; fetch: Fetcher; saves: SavesRepo }): Step {
  const { keys, fetch, saves } = deps
  return async (save) => {
    const body = buildSearchText(save)
    if (!body) return 'empty'
    const text = formatDocument(save.title, body)
    const hash = createHash('sha256').update(`${GEMINI_EMBED_MODEL}\n${text}`).digest('hex')
    if (saves.embeddingHash(save.id) === hash) return 'done'
    // Gemini is optional, so no key is not a partial save. Saving a key embeds these later.
    const key = keys.get()
    if (!key) return 'done'
    let vector: Float32Array
    try {
      vector = await embedText({ key, model: GEMINI_EMBED_MODEL, text, fetch })
    } catch (error) {
      if (!(error instanceof GeminiKeyRejected)) throw error
      keys.markRejected()
      return 'empty'
    }
    saves.setEmbedding(save.id, vector, hash)
    return 'done'
  }
}
