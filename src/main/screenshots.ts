import type { CreateScreenshotResult, SavesRepo } from './db/saves'
import { parseLink } from './links/parseLink'
import { deleteMedia, writeScreenshot } from './media/files'

interface Deps {
  saves: SavesRepo
  mediaRoot: string
  enqueue(saveId: string): void
}

/** Writes the image, saves it, and queues the save. Never leaves a file no save points to. */
export function saveScreenshot(
  { saves, mediaRoot, enqueue }: Deps,
  input: { image: unknown; url: string; note: string }
): CreateScreenshotResult {
  if (!(input.image instanceof Uint8Array)) return { ok: false, error: 'invalid_image' }
  if (input.url.trim() && !parseLink(input.url)) return { ok: false, error: 'invalid_url' }
  const screenshotPath = writeScreenshot(input.image, mediaRoot)
  if (!screenshotPath) return { ok: false, error: 'invalid_image' }

  const result = saves.createScreenshot({ url: input.url, note: input.note, screenshotPath })
  if (!result.ok || (result.duplicate && !result.attached)) deleteMedia(mediaRoot, screenshotPath)
  if (result.ok && (!result.duplicate || result.attached)) enqueue(result.save.id)
  return result
}
