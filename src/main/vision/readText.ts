import { execFile } from 'node:child_process'
import type { SavesRepo } from '../db/saves'
import type { Step } from '../jobs/queue'
import { resolveMediaPath } from '../media/files'

export type RunHelper = (
  path: string,
  args: string[],
  timeoutMs: number
) => Promise<{ code: number; stdout: string }>

/** The image's text, possibly `''`, or null when the image can't be opened. */
export type TextReader = (absolutePath: string) => Promise<string | null>

// The first Vision run after a reboot loads its models, about 28 s on the owner's Mac.
const TIMEOUT_MS = 45_000
const UNREADABLE = 2
const MAX_TEXT = 5000

const execFileHelper: RunHelper = (path, args, timeoutMs) =>
  new Promise((resolve, reject) => {
    execFile(path, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      if (error && (error.killed || typeof error.code !== 'number')) {
        reject(error.killed ? new Error(`Timed out after ${timeoutMs} ms`) : error)
      } else {
        resolve({ code: typeof error?.code === 'number' ? error.code : 0, stdout })
      }
    })
  })

export function createTextReader(
  helperPath: string,
  run: RunHelper = execFileHelper,
  timeoutMs = TIMEOUT_MS
): TextReader {
  return async (absolutePath) => {
    const { code, stdout } = await run(helperPath, [absolutePath], timeoutMs)
    if (code === UNREADABLE) return null
    if (code !== 0) throw new Error(`read-text exited with ${code}`)
    const { text } = JSON.parse(stdout) as { text: unknown }
    if (typeof text !== 'string') throw new Error('read-text printed no text')
    return text
  }
}

export function createReadTextStep({
  readText,
  saves,
  mediaRoot
}: {
  readText: TextReader
  saves: SavesRepo
  mediaRoot: string
}): Step {
  return async (save) => {
    const image = save.screenshotPath ?? save.thumbnailPath
    const path = image && resolveMediaPath(mediaRoot, image)
    if (!path) return 'done'
    const text = await readText(path)
    // An image Vision can't open won't open on Retry either.
    if (text === null) return 'done'
    const trimmed = text.trim()
    if (trimmed) saves.applyExtraction(save.id, { extractedText: trimmed.slice(0, MAX_TEXT) })
    return 'done'
  }
}
