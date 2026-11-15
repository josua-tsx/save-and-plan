import type { Save } from '@shared/types'

const MAX_LENGTH = 8000

/** A save's text for its embedding, in the keyword index's column order. */
export function buildSearchText(save: Save): string {
  const fields: [string, string | null][] = [
    ['Title', save.title],
    ['Note', save.note],
    ['Tags', save.tags.join(', ')],
    ['Summary', save.summary],
    ['Author', save.author],
    ['Caption', save.caption],
    ['Text in image', save.extractedText],
    ['Image', save.imageDescription]
  ]
  return fields
    .filter(([, value]) => value?.trim())
    .map(([label, value]) => `${label}: ${value!.trim()}`)
    .join('\n')
    .slice(0, MAX_LENGTH)
}
