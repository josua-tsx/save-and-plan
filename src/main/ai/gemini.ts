import type { Fetcher } from '../extract/types'

// Gate B, 2026-11-15: two tight sentences, about 11 s.
export const GEMINI_IMAGE_MODEL = 'gemini-3.5-flash'

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const TIMEOUT_MS = 30_000

const PROMPT =
  'Describe this saved image in two sentences for a personal search index: what it shows and what ' +
  'it is about. Name any products, tools, dishes, places, or people that are clearly identifiable.'

/** Gemini refused the key itself, so retrying with the same key won't help. */
export class GeminiKeyRejected extends Error {
  constructor() {
    super('Gemini rejected the API key')
    this.name = 'GeminiKeyRejected'
  }
}

interface GenerateResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
}

/**
 * POSTs to a Gemini model method and returns the parsed JSON.
 * Errors never carry the key: a refused key is GeminiKeyRejected, anything else a plain message.
 */
export async function geminiPost(deps: {
  key: string
  path: string
  body: unknown
  fetch: Fetcher
  timeoutMs?: number
}): Promise<unknown> {
  const { key, path, body, fetch, timeoutMs = TIMEOUT_MS } = deps
  let response: Response
  try {
    response = await fetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch (error) {
    // Fetch errors can quote the request headers, and the queue stores error messages on disk.
    const timedOut = error instanceof Error && error.name === 'TimeoutError'
    // eslint-disable-next-line preserve-caught-error -- the cause can quote the key
    throw new Error(timedOut ? 'Gemini timed out' : 'Gemini request failed')
  }
  if (response.status === 401 || response.status === 403) throw new GeminiKeyRejected()
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    if (response.status === 400 && text.includes('API_KEY_INVALID')) throw new GeminiKeyRejected()
    throw new Error(`Gemini HTTP ${response.status}`)
  }
  return response.json()
}

/** The description, or null when Gemini answers without text, as it does for a safety block. */
export async function describeImage(deps: {
  key: string
  model: string
  image: { bytes: Uint8Array; mimeType: string }
  fetch: Fetcher
}): Promise<string | null> {
  const { key, model, image, fetch } = deps
  const json = (await geminiPost({
    key,
    path: `${model}:generateContent`,
    body: {
      contents: [
        {
          parts: [
            { text: PROMPT },
            {
              inline_data: {
                mime_type: image.mimeType,
                data: Buffer.from(image.bytes).toString('base64')
              }
            }
          ]
        }
      ]
    },
    fetch
  })) as GenerateResponse
  const text = (json.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim()
  return text || null
}
