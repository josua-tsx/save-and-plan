import { FETCH_TIMEOUT_MS, extractPreview, usableStatus } from './generic'
import type { Extractor, Fetcher } from './types'

// Instagram sends preview tags to Facebook's crawler, and only for /reel/<code>/ and /p/<code>/.
// Every other form, /reels/ included, redirects to the login page.
const CRAWLER_USER_AGENT =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
// The code must be the last segment, so /reels/audio/<id>/ doesn't read as a post.
const POST_PATH = /^\/(?:(?!share\/)[^/]+\/)?(p|reels?|tv)\/([A-Za-z0-9_-]+)\/?$/
// /share/<kind>/<token>/ links carry a token, not the post code, and redirect to the post.
const SHARE_PATH = /^\/share\//
const TITLE = /^(.+?) on Instagram(?:: "([\s\S]*)")?$/
const DESCRIPTION_SUFFIX = /\s+-\s+@\S+ on [A-Z][a-z]+ \d{1,2}, \d{4}$/

export function instagramPostUrl(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (!/(^|\.)instagram\.com$/.test(parsed.hostname)) return null
  const match = POST_PATH.exec(parsed.pathname)
  if (!match) return null
  return `https://www.instagram.com/${match[1] === 'p' ? 'p' : 'reel'}/${match[2]}/`
}

async function resolveShareLink(url: string, fetch: Fetcher): Promise<string | null> {
  const response = await fetch(url, {
    headers: { 'User-Agent': CRAWLER_USER_AGENT },
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  })
  await response.body?.cancel()
  if (!usableStatus(response.status)) return null
  return instagramPostUrl(response.url)
}

function isShareLink(url: string): boolean {
  try {
    return SHARE_PATH.test(new URL(url).pathname)
  } catch {
    return false
  }
}

export const extractInstagram: Extractor = async (url, fetch) => {
  if (isShareLink(url)) {
    const resolved = await resolveShareLink(url, fetch)
    return resolved ? extractInstagram(resolved, fetch) : { noPage: true }
  }
  const postUrl = instagramPostUrl(url)
  if (!postUrl) return {}
  const { title, caption, ...rest } = await extractPreview(postUrl, fetch, CRAWLER_USER_AGENT)
  const named = title ? TITLE.exec(title) : null
  const text = named?.[2]?.trim() || caption?.replace(DESCRIPTION_SUFFIX, '')
  return {
    ...rest,
    ...(named && { author: named[1] }),
    ...(text && { caption: text })
  }
}
