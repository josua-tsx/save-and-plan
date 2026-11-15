import { parseLink } from '../links/parseLink'
import { extractGeneric, FETCH_TIMEOUT_MS, MAX_PAGE_BYTES, usableStatus } from './generic'
import { readTextCapped } from './meta'
import type { Extraction, Extractor } from './types'

// The watch page only includes the video's length for a browser.
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/130.0 Safari/537.36'
const LENGTH = /"lengthSeconds":"(\d+)"/
// Linear: the page can be 3 MB.
const DESCRIPTION = /"shortDescription":"((?:[^"\\]|\\.)*)"/
const MAX_CAPTION = 2000

function description(page: string): string | undefined {
  const escaped = DESCRIPTION.exec(page)?.[1]
  if (!escaped) return undefined
  try {
    const text = (JSON.parse(`"${escaped}"`) as string).replace(/\s+/g, ' ').trim()
    return text ? text.slice(0, MAX_CAPTION) : undefined
  } catch {
    return undefined
  }
}

export function youTubeVideoId(url: string): string | null {
  const link = parseLink(url)
  if (!link) return null
  const parsed = new URL(link.normalizedUrl)
  if (parsed.hostname !== 'youtube.com' || parsed.pathname !== '/watch') return null
  return parsed.searchParams.get('v') || null
}

export const extractYouTube: Extractor = async (url, fetch) => {
  const id = youTubeVideoId(url)
  if (!id) return extractGeneric(url, fetch)
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`

  const oembed = await fetch(
    'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(watchUrl),
    { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
  )
  if (!usableStatus(oembed.status)) return {}
  const data = (await oembed.json()) as {
    title?: unknown
    author_name?: unknown
    thumbnail_url?: unknown
  }
  const text = (value: unknown): string | undefined =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined
  const result: Extraction = {}
  const title = text(data.title)
  const author = text(data.author_name)
  const imageUrl = text(data.thumbnail_url)
  if (title) result.title = title
  if (author) result.author = author
  if (imageUrl?.startsWith('https://')) result.imageUrl = imageUrl

  try {
    const page = await fetch(watchUrl, {
      headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    })
    const html = page.ok ? await readTextCapped(page, MAX_PAGE_BYTES) : ''
    const seconds = LENGTH.exec(html)?.[1]
    if (seconds) result.durationSeconds = Number(seconds)
    const caption = description(html)
    if (caption) result.caption = caption
  } catch {
    // The length and description are optional. The oEmbed fields already make this save useful.
  }
  return result
}
