export interface ParsedLink {
  /** The link as entered, trimmed, with https:// added when no scheme was given. */
  url: string
  /** Duplicate key: the same post reached through different link shapes gives the same value. */
  normalizedUrl: string
}

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i
const TRACKING_PREFIXES = ['utm_', '__cft__', '__tn__']
const TRACKING_NAMES = new Set(['fbclid', 'gclid', 'igshid', 'igsh', 'mibextid', 'ref_src', 'rdid'])
const YOUTUBE_TRACKING_NAMES = new Set(['si', 'feature', 't'])
const X_TRACKING_NAMES = new Set(['s', 't'])
const HOST_ALIASES: Record<string, string> = {
  'twitter.com': 'x.com',
  'mobile.twitter.com': 'x.com',
  'mobile.x.com': 'x.com',
  'old.reddit.com': 'reddit.com',
  'new.reddit.com': 'reddit.com'
}
const YOUTUBE_VIDEO_PATH = /^\/(?:shorts|live|embed)\/([^/]+)\/?$/

export function stripMobilePrefix(hostname: string): string {
  return hostname.toLowerCase().replace(/^(www|m)\./, '')
}

export function parseLink(input: string): ParsedLink | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  const url =
    !HAS_SCHEME.test(trimmed) && trimmed.includes('.') && !/\s/.test(trimmed)
      ? `https://${trimmed}`
      : trimmed

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  if (!parsed.hostname.includes('.') || parsed.username) return null

  let host = stripMobilePrefix(parsed.hostname)
  host = HOST_ALIASES[host] ?? host
  let path = parsed.pathname
  let params = new URLSearchParams(parsed.search)

  if (host === 'youtu.be' && path.length > 1) {
    params.set('v', path.slice(1).replace(/\/$/, ''))
    host = 'youtube.com'
    path = '/watch'
  }
  // One YouTube video has many addresses: shorts, live, embed, and watch links carrying
  // playlist or search context. They all reduce to watch?v=<id>.
  const videoPath = host === 'youtube.com' ? YOUTUBE_VIDEO_PATH.exec(path) : null
  if (videoPath) {
    params = new URLSearchParams({ v: videoPath[1] })
    path = '/watch'
  } else if (host === 'youtube.com' && path === '/watch' && params.has('v')) {
    params = new URLSearchParams({ v: params.get('v')! })
  }
  if (path !== '/' && path.endsWith('/')) path = path.slice(0, -1)

  const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com')
  const kept = [...params.entries()]
    .filter(([name]) => {
      if (TRACKING_PREFIXES.some((prefix) => name.startsWith(prefix))) return false
      if (TRACKING_NAMES.has(name)) return false
      if (isYouTube && YOUTUBE_TRACKING_NAMES.has(name)) return false
      if (host === 'x.com' && X_TRACKING_NAMES.has(name)) return false
      return true
    })
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const query = new URLSearchParams(kept).toString()

  const port = parsed.port && parsed.port !== '80' && parsed.port !== '443' ? `:${parsed.port}` : ''
  const normalizedUrl = `https://${host}${port}${path}${query ? `?${query}` : ''}`
  return { url, normalizedUrl }
}
