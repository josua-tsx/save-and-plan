import type { SaveFields, SavesRepo } from '../db/saves'
import type { Step } from '../jobs/queue'
import { downloadImage } from '../media/files'
import { extractGeneric } from './generic'
import { extractInstagram } from './instagram'
import type { Extractor, Fetcher } from './types'
import { extractYouTube } from './youtube'

interface Deps {
  fetch: Fetcher
  saves: SavesRepo
  mediaRoot: string
  extractors?: { youtube: Extractor; instagram: Extractor; generic: Extractor }
}

export function createExtractStep({
  fetch,
  saves,
  mediaRoot,
  extractors = { youtube: extractYouTube, instagram: extractInstagram, generic: extractGeneric }
}: Deps): Step {
  return async (save) => {
    if (!save.url) return 'done'
    const extract =
      save.platform === 'youtube' || save.platform === 'instagram'
        ? extractors[save.platform]
        : extractors.generic
    const { imageUrl, ...text } = await extract(save.url, fetch)
    const thumbnailPath = imageUrl ? await downloadImage(imageUrl, fetch, mediaRoot, save.id) : null

    const fields: SaveFields = {}
    for (const key of ['title', 'author', 'caption', 'durationSeconds'] as const) {
      if (text[key] !== undefined) Object.assign(fields, { [key]: text[key] })
    }
    if (thumbnailPath) fields.thumbnailPath = thumbnailPath
    saves.applyExtraction(save.id, fields)

    const found =
      fields.title || fields.caption || fields.thumbnailPath || fields.durationSeconds !== undefined
    return found || save.screenshotPath ? 'done' : 'empty'
  }
}
