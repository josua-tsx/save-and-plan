import type { Platform, Save } from '@shared/types'

export type StatusFilter = 'any' | 'not_done' | 'done' | 'planned' | 'not_planned'

export interface LibraryFilter {
  query: string
  status: StatusFilter
  platform: Platform | null
  folderId: string | null
}

/** `ranked` is null when there is no query, and then the list keeps its own order. */
export function filterSaves(saves: Save[], filter: LibraryFilter, ranked: string[] | null): Save[] {
  const byId = new Map(saves.map((save) => [save.id, save]))
  const ordered = ranked ? ranked.flatMap((id) => byId.get(id) ?? []) : saves
  return ordered.filter(
    (save) =>
      (filter.platform === null || save.platform === filter.platform) &&
      (filter.folderId === null || save.folderIds.includes(filter.folderId)) &&
      matchesStatus(save, filter.status)
  )
}

function matchesStatus(save: Save, status: StatusFilter): boolean {
  switch (status) {
    case 'any':
      return true
    case 'not_done':
      return !save.done
    case 'done':
      return save.done
    case 'planned':
      return save.planned
    case 'not_planned':
      return !save.planned
  }
}

export function emptyMessage(filter: LibraryFilter, total: number, shortcut: string): string {
  const searched = filter.query.trim() !== '' || filter.status !== 'any'
  if (filter.folderId !== null && !searched) {
    return 'Nothing in this folder yet. Right-click a save to add it.'
  }
  return total > 0 && (searched || filter.platform !== null)
    ? 'No saves match. Try other words or another filter.'
    : `No saves yet. Copy a link and press ${shortcut}.`
}
