import type { SavesRepo } from '../db/saves'
import { deleteMedia } from '../media/files'

/** The row goes first, so a file that can't be removed never brings the save back. */
export function deleteSave(deps: { saves: SavesRepo; mediaRoot: string }, id: string): boolean {
  const paths = deps.saves.delete(id)
  if (!paths) return false
  for (const path of paths) {
    try {
      deleteMedia(deps.mediaRoot, path)
    } catch (error) {
      console.error('Deleting a save image failed', error)
    }
  }
  return true
}
