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

// A tag's attributes may hold ">" inside quotes.
const META_TAG = /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi
const ATTRIBUTE = /([a-z][a-z0-9:_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi
const TITLE_TAG = /<title\b[^>]*>([\s\S]*?)<\/title>/i

/** Keys are the lowercased `property` or `name` of each `<meta>`. The first one wins. */
export function parseMeta(html: string): { tags: Map<string, string>; title: string | null } {
  const tags = new Map<string, string>()
  for (const [tag] of html.matchAll(META_TAG)) {
    const attributes = new Map<string, string>()
    for (const [, name, double, single, bare] of tag.matchAll(ATTRIBUTE)) {
      attributes.set(name.toLowerCase(), double ?? single ?? bare ?? '')
    }
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase()
    const content = attributes.get('content')
    if (key && content !== undefined && !tags.has(key)) tags.set(key, decodeEntities(content))
  }
  const title = TITLE_TAG.exec(html)?.[1]
  return { tags, title: title === undefined ? null : decodeEntities(title).trim() }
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
