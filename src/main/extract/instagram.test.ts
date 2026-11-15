import { expect, test, vi } from 'vitest'
import { extractInstagram, instagramPostUrl } from './instagram'
import { fakeResponse } from './testing'
import type { Fetcher } from './types'

const PAGE = `<html><head>
<meta property="og:title" content="ivanPOVs on Instagram: &quot;Asking a Taxi Driver Favorite Restaurant! Vlog 3&quot;" />
<meta property="og:description" content="Asking a Taxi Driver Favorite Restaurant! Vlog 3 - &#064;ivanfitteds on November 14, 2026" />
<meta property="og:image" content="https://scontent.cdninstagram.com/v/a.jpg?x=1&amp;y=2" />
<title>Instagram</title></head></html>`

test('instagramPostUrl gives the form Instagram previews for', () => {
  expect(instagramPostUrl('https://www.instagram.com/reels/Dftx2QjvrQA/')).toBe(
    'https://www.instagram.com/reel/Dftx2QjvrQA/'
  )
  expect(instagramPostUrl('https://instagram.com/reel/Dftx2QjvrQA/?igsh=abc')).toBe(
    'https://www.instagram.com/reel/Dftx2QjvrQA/'
  )
  expect(instagramPostUrl('https://www.instagram.com/ivanfitteds/reel/Dftx2QjvrQA/')).toBe(
    'https://www.instagram.com/reel/Dftx2QjvrQA/'
  )
  expect(instagramPostUrl('https://www.instagram.com/p/C1a2B3/')).toBe(
    'https://www.instagram.com/p/C1a2B3/'
  )
  expect(instagramPostUrl('https://www.instagram.com/ivanfitteds/')).toBeNull()
  expect(instagramPostUrl('https://www.instagram.com/')).toBeNull()
  expect(instagramPostUrl('https://www.instagram.com/share/reel/BAHf3yw0tW/')).toBeNull()
  expect(instagramPostUrl('https://www.instagram.com/reels/audio/1234567890/')).toBeNull()
})

test('a share link follows its redirect to the post', async () => {
  const fetch = vi.fn<Fetcher>(async (url) =>
    String(url).includes('/share/')
      ? fakeResponse('', { url: 'https://www.instagram.com/reel/Dftx2QjvrQA/?igsh=abc' })
      : fakeResponse(PAGE, { url: String(url) })
  )
  const result = await extractInstagram('https://www.instagram.com/share/reel/BAHf3yw0tW/', fetch)
  expect(result.author).toBe('ivanPOVs')
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    'https://www.instagram.com/share/reel/BAHf3yw0tW/',
    'https://www.instagram.com/reel/Dftx2QjvrQA/'
  ])
})

test('a share link that lands nowhere gives nothing', async () => {
  const fetch: Fetcher = async () =>
    fakeResponse('', { url: 'https://www.instagram.com/accounts/login/' })
  expect(await extractInstagram('https://www.instagram.com/share/reel/BAHf3yw0tW/', fetch)).toEqual(
    { noPage: true }
  )
})

test('reads the author, caption, and image as the Facebook crawler', async () => {
  const fetch = vi.fn<Fetcher>(async () =>
    fakeResponse(PAGE, { url: 'https://www.instagram.com/reel/Dftx2QjvrQA/' })
  )
  expect(await extractInstagram('https://www.instagram.com/reels/Dftx2QjvrQA/', fetch)).toEqual({
    author: 'ivanPOVs',
    caption: 'Asking a Taxi Driver Favorite Restaurant! Vlog 3',
    imageUrl: 'https://scontent.cdninstagram.com/v/a.jpg?x=1&y=2'
  })
  const [url, init] = fetch.mock.calls[0]
  expect(url).toBe('https://www.instagram.com/reel/Dftx2QjvrQA/')
  expect(new Headers(init?.headers).get('User-Agent')).toMatch(/^facebookexternalhit\//)
})

test('a login redirect gives nothing', async () => {
  const fetch: Fetcher = async () =>
    fakeResponse('<title>Login • Instagram</title>', {
      url: 'https://www.instagram.com/accounts/login/'
    })
  expect(await extractInstagram('https://www.instagram.com/reel/x/', fetch)).toEqual({
    noPage: true
  })
})

test('a profile link makes no request', async () => {
  const fetch = vi.fn<Fetcher>()
  expect(await extractInstagram('https://www.instagram.com/ivanfitteds/', fetch)).toEqual({})
  expect(fetch).not.toHaveBeenCalled()
})

test('a server error throws so the queue retries', async () => {
  const fetch: Fetcher = async () => fakeResponse('', { status: 503 })
  await expect(extractInstagram('https://www.instagram.com/reel/x/', fetch)).rejects.toThrow(
    'HTTP 503'
  )
})
