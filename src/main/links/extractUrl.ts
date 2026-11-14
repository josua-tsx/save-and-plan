import { parseLink } from './parseLink'

/** Returns the clipboard text when it is exactly one http(s) link, otherwise null. */
export function extractUrl(clipboardText: string): string | null {
  const trimmed = clipboardText.trim()
  if (/\s/.test(trimmed) || !/^https?:\/\//i.test(trimmed)) return null
  return parseLink(trimmed) ? trimmed : null
}
