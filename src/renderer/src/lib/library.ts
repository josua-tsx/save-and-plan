import type { Platform, Save } from '@shared/types'

export type StatusFilter = 'any' | 'not_done' | 'done'

export interface LibraryFilter {
  query: string
  status: StatusFilter
  platform: Platform | null
}

/** `ranked` is null when there is no query, and then the list keeps its own order. */
export function filterSaves(saves: Save[], filter: LibraryFilter, ranked: string[] | null): Save[] {
  const byId = new Map(saves.map((save) => [save.id, save]))
  const ordered = ranked ? ranked.flatMap((id) => byId.get(id) ?? []) : saves
  return ordered.filter(
    (save) =>
      (filter.platform === null || save.platform === filter.platform) &&
      (filter.status === 'any' || save.done === (filter.status === 'done'))
  )
}

export function emptyMessage(filter: LibraryFilter, total: number, shortcut: string): string {
  const narrowed = filter.query.trim() !== '' || filter.status !== 'any' || filter.platform !== null
  return total > 0 && narrowed
    ? 'No saves match. Try other words or another filter.'
    : `No saves yet. Copy a link and press ${shortcut}.`
}
