import type { Save } from './types'

/** A link as a person reads it: no scheme, no "www.", no trailing slash. */
export function displayUrl(url: string): string {
  return url
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '')
}

export function saveName(save: Save): string {
  return (
    save.title ?? save.caption ?? save.summary ?? (save.url ? displayUrl(save.url) : 'Screenshot')
  )
}
