import type { SavesRepo } from '../db/saves'
import type { Fetcher } from '../extract/types'
import type { Step } from '../jobs/queue'
import { resolveMediaPath } from '../media/files'
import { describeImage, GEMINI_IMAGE_MODEL, GeminiKeyRejected } from './gemini'
import type { KeyStore } from './keyStore'

/** A JPEG small enough to send, or null for an image that won't open. */
export type PrepareImage = (
  absolutePath: string
) => { bytes: Uint8Array; mimeType: 'image/jpeg' } | null

const MAX_DESCRIPTION = 1000

export function createDescribeStep(deps: {
  keys: KeyStore
  prepare: PrepareImage
  fetch: Fetcher
  saves: SavesRepo
  mediaRoot: string
}): Step {
  const { keys, prepare, fetch, saves, mediaRoot } = deps
  return async (save) => {
    const image = save.screenshotPath ?? save.thumbnailPath
    const path = image && resolveMediaPath(mediaRoot, image)
    if (!path) return 'done'
    const key = keys.get()
    if (!key) return 'empty'
    const prepared = prepare(path)
    if (!prepared) return 'empty'
    let text: string | null
    try {
      text = await describeImage({ key, model: GEMINI_IMAGE_MODEL, image: prepared, fetch })
    } catch (error) {
      if (!(error instanceof GeminiKeyRejected)) throw error
      keys.markRejected()
      return 'empty'
    }
    if (!text) return 'empty'
    saves.applyExtraction(save.id, { imageDescription: text.slice(0, MAX_DESCRIPTION) })
    return 'done'
  }
}
