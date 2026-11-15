import { describe, expect, it } from 'vitest'
import type { Fetcher } from '../extract/types'
import { describeImage, GeminiKeyRejected, GeminiRateLimited, generateJson } from './gemini'

const image = { bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/jpeg' as const }

function respond(
  status: number,
  body: unknown
): Fetcher & { calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(body), { status })
  }) as Fetcher & { calls: typeof calls }
  fetch.calls = calls
  return fetch
}

const answer = (text: string): unknown => ({ candidates: [{ content: { parts: [{ text }] } }] })

describe('describeImage', () => {
  it('sends the image and returns the text', async () => {
    const fetch = respond(200, answer('  A bowl of ramen.  '))
    const text = await describeImage({ key: 'k-123', model: 'gemini-3.5-flash', image, fetch })
    expect(text).toBe('A bowl of ramen.')
    const { url, init } = fetch.calls[0]
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent'
    )
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('k-123')
    expect(url).not.toContain('k-123')
    const body = JSON.parse(String(init?.body))
    const parts = body.contents[0].parts
    expect(parts[0].text).toContain('personal search index')
    expect(parts[1].inline_data).toEqual({ mime_type: 'image/jpeg', data: 'AQID' })
  })

  it('a blocked answer is null', async () => {
    const fetch = respond(200, { promptFeedback: { blockReason: 'SAFETY' } })
    expect(await describeImage({ key: 'k', model: 'm', image, fetch })).toBeNull()
  })

  it('a rejected key throws GeminiKeyRejected', async () => {
    const invalid = {
      error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] }
    }
    await expect(
      describeImage({ key: 'k', model: 'm', image, fetch: respond(400, invalid) })
    ).rejects.toBeInstanceOf(GeminiKeyRejected)
    await expect(
      describeImage({ key: 'k', model: 'm', image, fetch: respond(403, {}) })
    ).rejects.toBeInstanceOf(GeminiKeyRejected)
  })

  it('a 429 throws', async () => {
    await expect(
      describeImage({ key: 'k', model: 'm', image, fetch: respond(429, {}) })
    ).rejects.toThrow('Gemini rate limit reached')
  })

  it('a fetch that throws is replaced with a message that cannot hold the key', async () => {
    const fetch: Fetcher = async () => {
      throw new TypeError('Invalid header value: "secret-key"')
    }
    const error = await describeImage({ key: 'secret-key', model: 'm', image, fetch }).catch(
      (e: Error) => e
    )
    expect(String(error)).toBe('Error: Gemini request failed')
  })

  it('a timeout says so', async () => {
    const fetch: Fetcher = async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError')
    }
    await expect(describeImage({ key: 'k', model: 'm', image, fetch })).rejects.toThrow(
      'Gemini timed out'
    )
  })

  it('an error never includes the key', async () => {
    const error = await describeImage({
      key: 'secret-key',
      model: 'm',
      image,
      fetch: respond(500, { error: { message: 'boom' } })
    }).catch((e: Error) => e)
    expect(String(error)).not.toContain('secret-key')
  })
})

describe('generateJson', () => {
  const schema = { type: 'object', properties: { i1: { type: 'string' } }, required: ['i1'] }

  it('a 429 throws GeminiRateLimited', async () => {
    const fetch = respond(429, { error: { code: 429 } })
    await expect(
      generateJson({ key: 'k', model: 'm', system: 's', user: 'u', schema, fetch })
    ).rejects.toBeInstanceOf(GeminiRateLimited)
  })

  it('generateJson sends the schema and returns the text', async () => {
    const fetch = respond(200, answer('{"i1":"2026-11-16"}'))
    const text = await generateJson({
      key: 'k',
      model: 'gemini-2.5-flash',
      system: 'Arrange things.',
      user: 'Items: i1',
      schema,
      fetch
    })
    expect(text).toBe('{"i1":"2026-11-16"}')
    const { url, init } = fetch.calls[0]
    expect(url).toContain('/gemini-2.5-flash:generateContent')
    const body = JSON.parse(String(init?.body))
    expect(body.generationConfig).toEqual({
      responseMimeType: 'application/json',
      responseJsonSchema: schema
    })
    expect(body.systemInstruction.parts[0].text).toBe('Arrange things.')
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Items: i1' }] }])
  })

  it('an answer with no text is null', async () => {
    const fetch = respond(200, {})
    expect(
      await generateJson({ key: 'k', model: 'm', system: 's', user: 'u', schema, fetch })
    ).toBeNull()
  })

  it('an aborted signal stops the request', async () => {
    let seen: AbortSignal | undefined
    const fetch: Fetcher = (_url, init) =>
      new Promise((_resolve, reject) => {
        seen = init?.signal ?? undefined
        if (seen?.aborted) reject(new DOMException('aborted', 'AbortError'))
        seen?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })
    const controller = new AbortController()
    controller.abort()
    await expect(
      generateJson({
        key: 'k',
        model: 'm',
        system: 's',
        user: 'u',
        schema,
        fetch,
        signal: controller.signal
      })
    ).rejects.toThrow()
    expect(seen?.aborted).toBe(true)
  })
})
