import { expect, test } from 'vitest'
import { extractGeneric } from './generic'
import { fakeResponse } from './testing'
import type { Fetcher } from './types'

const FB_URL = 'https://www.facebook.com/photo/?fbid=1692659362218633&set=a.302872087864041'

function fetchReturning(
  body: string,
  init: Parameters<typeof fakeResponse>[1] = {}
): Fetcher & { calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetcher = async (url: string, requestInit?: RequestInit): Promise<Response> => {
    calls.push({ url, init: requestInit })
    return fakeResponse(body, { url, ...init })
  }
  return Object.assign(fetcher, { calls })
}

test('facebook post from preview tags', async () => {
  const html = `<title>Facebook</title>
    <meta property="og:title" content="Rebengga - Ok lang yan Chovy at least nakaabot na finals,...">
    <meta property="og:description" content="Ok lang yan Chovy at least nakaabot na finals, 2027 is the year??">
    <meta property="og:image" content="https://scontent.fmnl25-4.fna.fbcdn.net/v/abc.jpg">`
  expect(await extractGeneric(FB_URL, fetchReturning(html, { url: FB_URL }))).toEqual({
    title: 'Rebengga - Ok lang yan Chovy at least nakaabot na finals,...',
    caption: 'Ok lang yan Chovy at least nakaabot na finals, 2027 is the year??',
    imageUrl: 'https://scontent.fmnl25-4.fna.fbcdn.net/v/abc.jpg'
  })
})

test('sends the Twitterbot user agent', async () => {
  const fetcher = fetchReturning('<title>x</title>')
  await extractGeneric('https://example.com/', fetcher)
  const headers = new Headers(fetcher.calls[0].init?.headers)
  expect(headers.get('user-agent')).toBe('Twitterbot/1.0')
})

test('instagram login redirect gives nothing', async () => {
  const html =
    '<title>Login • Instagram</title><meta name="description" content="Welcome back to Instagram. Sign in to check out">'
  const fetcher = fetchReturning(html, {
    url: 'https://www.instagram.com/accounts/login/?next=%2Freels%2FDftx2QjvrQA%2F'
  })
  expect(await extractGeneric('https://www.instagram.com/reels/Dftx2QjvrQA/', fetcher)).toEqual({
    noPage: true
  })
})

test('drops a placeholder title', async () => {
  expect(await extractGeneric(FB_URL, fetchReturning('<title>Facebook</title>'))).toEqual({})
  expect(
    await extractGeneric(
      'https://example.com/a',
      fetchReturning(
        '<meta property="og:site_name" content="Example"><meta property="og:title" content="Example">'
      )
    )
  ).toEqual({})
})

test('tiktok title becomes the author', async () => {
  const html = `<title>TikTok · jeoleeverse</title>
    <meta property="og:title" content="TikTok · jeoleeverse">
    <meta property="og:image" content="https://p16-common-sign.tiktokcdn.com/a.jpeg">`
  expect(
    await extractGeneric(
      'https://www.tiktok.com/@_jegeh/video/7708005028493004052',
      fetchReturning(html)
    )
  ).toEqual({ author: 'jeoleeverse', imageUrl: 'https://p16-common-sign.tiktokcdn.com/a.jpeg' })
})

test('falls back to the title tag and description', async () => {
  const html = `<title>Resources · Mar Wie Ang</title>
    <meta name="description" content="I integrate custom systems where a business needs them most.">`
  expect(await extractGeneric('https://www.marwieang.com/resources', fetchReturning(html))).toEqual(
    {
      title: 'Resources · Mar Wie Ang',
      caption: 'I integrate custom systems where a business needs them most.'
    }
  )
})

test('resolves and filters image urls', async () => {
  const image = async (src: string): Promise<string | undefined> =>
    (
      await extractGeneric(
        'https://example.com/posts/1',
        fetchReturning(`<title>T</title><meta property="og:image" content="${src}">`)
      )
    ).imageUrl
  expect(await image('/img/a.png')).toBe('https://example.com/img/a.png')
  expect(await image('//cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png')
  expect(await image('data:image/png;base64,AAAA')).toBeUndefined()
  expect(await image('javascript:alert(1)')).toBeUndefined()
})

test('reads author when it is not a url', async () => {
  const page = (author: string): string =>
    `<title>T</title><meta name="author" content="${author}">`
  expect((await extractGeneric('https://example.com/', fetchReturning(page('Ana')))).author).toBe(
    'Ana'
  )
  expect(
    (await extractGeneric('https://example.com/', fetchReturning(page('https://x.com/ana')))).author
  ).toBeUndefined()
})

test('collapses whitespace, drops a caption equal to the title, and trims length', async () => {
  const long = 'x'.repeat(400)
  const html = `<meta property="og:title" content="  Two\n  lines ">
    <meta property="og:description" content="Two lines">
    <meta name="twitter:title" content="${long}">`
  expect(await extractGeneric('https://example.com/', fetchReturning(html))).toEqual({
    title: 'Two lines'
  })
  const titled = await extractGeneric(
    'https://example.com/',
    fetchReturning(`<title>${long}</title>`)
  )
  expect(titled.title).toHaveLength(300)
})

test('404 gives nothing', async () => {
  expect(
    await extractGeneric(
      'https://example.com/',
      fetchReturning('<title>Gone</title>', { status: 404 })
    )
  ).toEqual({ noPage: true })
})

test.each([503, 429])('%i throws', async (status) => {
  await expect(
    extractGeneric('https://example.com/', fetchReturning('', { status }))
  ).rejects.toThrow(`HTTP ${status}`)
})

test('network error throws', async () => {
  const fetcher: Fetcher = async () => {
    throw new TypeError('fetch failed')
  }
  await expect(extractGeneric('https://example.com/', fetcher)).rejects.toThrow('fetch failed')
})

test('non-html gives nothing', async () => {
  expect(
    await extractGeneric(
      'https://example.com/file.pdf',
      fetchReturning('%PDF', { contentType: 'application/pdf' })
    )
  ).toEqual({ noPage: true })
})
