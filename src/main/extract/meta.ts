const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0'
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, ref: string) => {
    if (ref[0] !== '#') return NAMED[ref.toLowerCase()] ?? match
    const code =
      ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : Number(ref.slice(1))
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
  })
}

const META_START = /<meta[\s/>]/gi
const TITLE_START = /<title[\s>]/i
const TITLE_END = /<\/title\s*>/gi
const ATTRIBUTE = /([a-z][a-z0-9:_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi
// Real tags are far shorter. The cap keeps a crafted page from making the scan quadratic.
const MAX_TAG_LENGTH = 8192

/**
 * Index just past the `>` that closes the tag opened at `start`, skipping quoted `>`.
 * Returns the negated stopping index when no `>` comes within the cap.
 */
function tagEnd(html: string, start: number): number {
  const limit = Math.min(html.length, start + MAX_TAG_LENGTH)
  let quote: string | null = null
  for (let i = start + 1; i < limit; i++) {
    const c = html[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '>') return i + 1
  }
  return -limit
}

/** Keys are the lowercased `property` or `name` of each `<meta>`. The first one wins. */
export function parseMeta(html: string): { tags: Map<string, string>; title: string | null } {
  const tags = new Map<string, string>()
  META_START.lastIndex = 0
  for (let match = META_START.exec(html); match; match = META_START.exec(html)) {
    const end = tagEnd(html, match.index)
    META_START.lastIndex = Math.abs(end)
    if (end < 0) continue
    const attributes = new Map<string, string>()
    for (const [, name, double, single, bare] of html.slice(match.index, end).matchAll(ATTRIBUTE)) {
      attributes.set(name.toLowerCase(), double ?? single ?? bare ?? '')
    }
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase()
    const content = attributes.get('content')
    if (key && content !== undefined && !tags.has(key)) tags.set(key, decodeEntities(content))
  }
  return { tags, title: readTitle(html) }
}

function readTitle(html: string): string | null {
  const open = TITLE_START.exec(html)
  if (!open) return null
  const start = tagEnd(html, open.index)
  if (start < 0) return null
  TITLE_END.lastIndex = start
  const close = TITLE_END.exec(html)
  return close ? decodeEntities(html.slice(start, close.index)).trim() : null
}

/** Reads the body as UTF-8 text, stopping and cancelling the download at `maxBytes`. */
export async function readTextCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let received = 0
  while (received < maxBytes) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    const part = value.subarray(0, maxBytes - received)
    received += part.length
    text += decoder.decode(part, { stream: true })
  }
  await reader.cancel()
  return text + decoder.decode()
}
