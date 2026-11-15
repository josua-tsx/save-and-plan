import { readTextCapped, parseMeta } from './meta'
import type { Extraction, Extractor, Fetcher } from './types'

// Gate A: Facebook and TikTok send preview tags only to a crawler like this one.
export const PREVIEW_USER_AGENT = 'Twitterbot/1.0'
export const FETCH_TIMEOUT_MS = 15_000
export const MAX_PAGE_BYTES = 3 * 1024 * 1024

/** Titles platforms put on every page, which say nothing about the post. */
const PLACEHOLDER_TITLES = new Set(
  [
    'Facebook',
    'Instagram',
    'Login • Instagram',
    'TikTok - Make Your Day',
    'X',
    'Reddit',
    'Pinterest',
    'YouTube'
  ].map((t) => t.toLowerCase())
)
const TIKTOK_ACCOUNT_TITLE = /^TikTok · (.+)$/
const MAX_TITLE = 300
const MAX_CAPTION = 2000

/** Throws for statuses that may succeed later; returns false for ones that never will. */
export function usableStatus(status: number): boolean {
  if (status === 429 || status >= 500) throw new Error(`HTTP ${status}`)
  return status >= 200 && status < 300
}

function clean(text: string | null | undefined, max: number): string | undefined {
  const collapsed = text?.replace(/\s+/g, ' ').trim()
  return collapsed ? collapsed.slice(0, max) : undefined
}

function webUrl(value: string | undefined, base: string): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value, base)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined
  } catch {
    return undefined
  }
}

function isLoginPage(finalUrl: string): boolean {
  try {
    const path = new URL(finalUrl).pathname
    return path.startsWith('/accounts/login') || path.startsWith('/login')
  } catch {
    return false
  }
}

export const extractGeneric: Extractor = (url, fetch) =>
  extractPreview(url, fetch, PREVIEW_USER_AGENT)

/** Reads a page's preview tags, fetched as the crawler named by `userAgent`. */
export async function extractPreview(
  url: string,
  fetch: Fetcher,
  userAgent: string
): Promise<Extraction> {
  const response = await fetch(url, {
    headers: { 'User-Agent': userAgent, 'Accept-Language': 'en-US,en;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  })
  if (!usableStatus(response.status)) return { noPage: true }
  const finalUrl = response.url || url
  if (isLoginPage(finalUrl)) return { noPage: true }
  if (!(response.headers.get('content-type') ?? '').includes('html')) return { noPage: true }
  return previewFromHtml(await readTextCapped(response, MAX_PAGE_BYTES), finalUrl)
}

/** The preview fields in a page's HTML. Relative image URLs resolve against `finalUrl`. */
export function previewFromHtml(html: string, finalUrl: string): Extraction {
  const { tags, title: titleTag } = parseMeta(html)
  let title = clean(tags.get('og:title') ?? tags.get('twitter:title') ?? titleTag, MAX_TITLE)
  let caption = clean(
    tags.get('og:description') ?? tags.get('twitter:description') ?? tags.get('description'),
    MAX_CAPTION
  )
  const imageUrl = webUrl(
    tags.get('og:image') ?? tags.get('og:image:url') ?? tags.get('twitter:image'),
    finalUrl
  )
  const authorTag = clean(tags.get('author') ?? tags.get('article:author'), MAX_TITLE)
  let author = authorTag && !/^https?:\/\//i.test(authorTag) ? authorTag : undefined

  const siteName = clean(tags.get('og:site_name'), MAX_TITLE)?.toLowerCase()
  if (title && (PLACEHOLDER_TITLES.has(title.toLowerCase()) || title.toLowerCase() === siteName)) {
    title = undefined
  }
  const account = title && TIKTOK_ACCOUNT_TITLE.exec(title)
  if (account) {
    author = account[1]
    title = undefined
  }
  if (caption && caption === title) caption = undefined

  const result: Extraction = { title, author, caption, imageUrl }
  for (const key of Object.keys(result) as (keyof Extraction)[]) {
    if (result[key] === undefined) delete result[key]
  }
  return result
}
