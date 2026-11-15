import { extractPreview } from './generic'
import type { Extractor } from './types'

// Instagram sends preview tags to Facebook's crawler, and only for /reel/<code>/ and /p/<code>/.
// Every other form, /reels/ included, redirects to the login page.
const CRAWLER_USER_AGENT =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
const POST_PATH = /^\/(?:[^/]+\/)?(p|reels?|tv)\/([A-Za-z0-9_-]+)/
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

export const extractInstagram: Extractor = async (url, fetch) => {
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
