import type { SaveFields, SavesRepo } from '../db/saves'
import type { Step } from '../jobs/queue'
import { deleteMedia, downloadImage, writeThumbnail } from '../media/files'
import { extractGeneric, previewFromHtml } from './generic'
import { extractInstagram } from './instagram'
import type { Extraction, Extractor, Fetcher, PageRenderer } from './types'
import { extractYouTube } from './youtube'

interface Deps {
  fetch: Fetcher
  saves: SavesRepo
  mediaRoot: string
  extractors?: { youtube: Extractor; instagram: Extractor; generic: Extractor }
  /** Used when a web page's plain fetch finds no picture, as on bot-checked or image-less pages. */
  render?: PageRenderer
}

export function createExtractStep({
  fetch,
  saves,
  mediaRoot,
  render,
  extractors = { youtube: extractYouTube, instagram: extractInstagram, generic: extractGeneric }
}: Deps): Step {
  /** Fills what the plain fetch missed from the page as a browser shows it. Fetched fields win. */
  async function withRenderedPage(
    url: string,
    fetched: Extraction
  ): Promise<Extraction & { screenshot?: Uint8Array }> {
    const page = await render!(url)
    if (!page) return fetched
    const rendered = previewFromHtml(page.html, page.finalUrl)
    return { ...rendered, ...fetched, screenshot: page.screenshot ?? undefined }
  }

  return async (save) => {
    if (!save.url) return 'done'
    const extract =
      save.platform === 'youtube' || save.platform === 'instagram'
        ? extractors[save.platform]
        : extractors.generic
    const fetched = await extract(save.url, fetch)
    const { imageUrl, ...text } =
      extract === extractors.generic &&
      !fetched.imageUrl &&
      !fetched.noPage &&
      !save.screenshotPath &&
      render
        ? await withRenderedPage(save.url, fetched)
        : { ...fetched, screenshot: undefined }
    let thumbnailPath = imageUrl ? await downloadImage(imageUrl, fetch, mediaRoot, save.id) : null
    if (!thumbnailPath && text.screenshot) {
      thumbnailPath = writeThumbnail(text.screenshot, mediaRoot, save.id)
    }
    if (!saves.get(save.id)) {
      if (thumbnailPath) deleteMedia(mediaRoot, thumbnailPath)
      return 'done'
    }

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
