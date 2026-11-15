import type { Platform, Save } from '@shared/types'

export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  reddit: 'Reddit',
  pinterest: 'Pinterest',
  other: 'Web'
}

/** A link as a person reads it: no scheme, no "www.", no trailing slash. */
export function displayUrl(url: string): string {
  return url
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '')
}

const sameYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const otherYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric'
})

/** "Nov 8", or "Nov 8, 2025" outside the current year. */
export function formatSaveDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  return (date.getFullYear() === now.getFullYear() ? sameYear : otherYear).format(date)
}

export interface Source {
  platform: Platform
  count: number
  /** Newest first, as `saves` was given. */
  saves: Save[]
}

/** One entry per platform that has saves, most saves first. Ties keep the newest source first. */
export function groupBySource(saves: Save[]): Source[] {
  const byPlatform = new Map<Platform, Save[]>()
  for (const save of saves) {
    const list = byPlatform.get(save.platform)
    if (list) list.push(save)
    else byPlatform.set(save.platform, [save])
  }
  return [...byPlatform]
    .map(([platform, list]) => ({ platform, count: list.length, saves: list }))
    .sort((a, b) => b.count - a.count)
}
