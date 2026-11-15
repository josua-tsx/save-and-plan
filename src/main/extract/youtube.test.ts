import { expect, test } from 'vitest'
import { fakeResponse } from './testing'
import type { Fetcher } from './types'
import { extractYouTube, youTubeVideoId } from './youtube'

const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const OEMBED = JSON.stringify({
  title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
  author_name: 'Rick Astley',
  thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
})
const WATCH = '<html><script>var x = {"videoDetails":{"lengthSeconds":"213"}}</script></html>'

type Route = (url: string, init?: RequestInit) => Response | Promise<Response>

function routes(
  oembed: Route,
  watch: Route = () => fakeResponse(WATCH)
): Fetcher & { urls: string[]; agents: (string | null)[] } {
  const urls: string[] = []
  const agents: (string | null)[] = []
  const fetcher = async (url: string, init?: RequestInit): Promise<Response> => {
    urls.push(url)
    agents.push(new Headers(init?.headers).get('user-agent'))
    if (url.startsWith('https://www.youtube.com/oembed')) return oembed(url, init)
    if (url.startsWith('https://www.youtube.com/watch')) return watch(url, init)
    return fakeResponse('<title>YouTube</title>', { url })
  }
  return Object.assign(fetcher, { urls, agents })
}

test('video from oembed and watch page', async () => {
  const fetcher = routes(() => fakeResponse(OEMBED, { contentType: 'application/json' }))
  expect(await extractYouTube('https://youtu.be/dQw4w9WgXcQ?si=abc', fetcher)).toEqual({
    title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
    author: 'Rick Astley',
    imageUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    durationSeconds: 213
  })
  expect(fetcher.urls[0]).toBe(
    'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(VIDEO)
  )
  expect(fetcher.urls[1]).toBe(VIDEO)
  expect(fetcher.agents[1]).toMatch(/^Mozilla\/5\.0 \(Macintosh/)
})

test('youtu.be and shorts links use the same video id', () => {
  expect(youTubeVideoId('https://youtu.be/abc123?si=x')).toBe('abc123')
  expect(youTubeVideoId('https://www.youtube.com/shorts/abc123')).toBe('abc123')
  expect(youTubeVideoId('https://m.youtube.com/watch?v=abc123&t=5')).toBe('abc123')
  expect(youTubeVideoId('https://www.youtube.com/')).toBeNull()
  expect(youTubeVideoId('https://www.youtube.com/@RickAstleyYT')).toBeNull()
})

test('the home page falls back to the generic extractor', async () => {
  const fetcher = routes(() => {
    throw new Error('oembed must not be called')
  })
  expect(await extractYouTube('https://www.youtube.com/', fetcher)).toEqual({})
  expect(fetcher.urls).toEqual(['https://www.youtube.com/'])
  expect(fetcher.agents).toEqual(['Twitterbot/1.0'])
})

test('a private video gives nothing', async () => {
  const fetcher = routes(() => fakeResponse('Unauthorized', { status: 401 }))
  expect(await extractYouTube(VIDEO, fetcher)).toEqual({})
  expect(fetcher.urls).toHaveLength(1)
})

test('a watch page failure keeps the oembed fields', async () => {
  const fetcher = routes(
    () => fakeResponse(OEMBED, { contentType: 'application/json' }),
    () => {
      throw new TypeError('fetch failed')
    }
  )
  const result = await extractYouTube(VIDEO, fetcher)
  expect(result.title).toBe('Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)')
  expect(result.durationSeconds).toBeUndefined()
})

test('oembed 503 throws', async () => {
  await expect(
    extractYouTube(
      VIDEO,
      routes(() => fakeResponse('', { status: 503 }))
    )
  ).rejects.toThrow('HTTP 503')
})

const watchWith =
  (description: string): Route =>
  () =>
    fakeResponse(
      `<script>var x = {"videoDetails":{"lengthSeconds":"213","shortDescription":${JSON.stringify(description)}}}</script>`
    )

test('reads the description from the watch page', async () => {
  const fetcher = routes(
    () => fakeResponse(OEMBED, { contentType: 'application/json' }),
    watchWith('Line one\nLine "two" 📚')
  )
  const result = await extractYouTube(VIDEO, fetcher)
  expect(result.caption).toBe('Line one Line "two" 📚')
  expect(result.durationSeconds).toBe(213)
})

test('a long description is cut to 2000 characters', async () => {
  const fetcher = routes(
    () => fakeResponse(OEMBED, { contentType: 'application/json' }),
    watchWith('x'.repeat(5000))
  )
  expect((await extractYouTube(VIDEO, fetcher)).caption).toHaveLength(2000)
})
