import type { ImportSummary } from '@shared/types'

const saves = (n: number): string => `${n} ${n === 1 ? 'save' : 'saves'}`

export function importStatus(result: ImportSummary): string {
  if (!result.ok) {
    if (result.error === 'not_export') return "That folder isn't a Save and Plan export."
    if (result.error === 'newer') {
      return 'This export is from a newer version of Save and Plan. Update the app first.'
    }
    return "Couldn't import the library. Try again."
  }
  const { added, skipped } = result
  if (added === 0) {
    if (skipped === 0) return 'Nothing new. The export has no saves.'
    return `Nothing new. ${skipped === 1 ? 'Its 1 save is' : `All ${skipped} saves are`} already here.`
  }
  return skipped === 0
    ? `Added ${saves(added)}.`
    : `Added ${saves(added)}. Skipped ${skipped} already here.`
}
