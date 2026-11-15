import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, normalize, sep } from 'node:path'
import type { Fetcher } from '../extract/types'

export type ImageType = 'png' | 'jpg' | 'gif' | 'webp'

const MEDIA_FOLDERS = ['thumbnails', 'screenshots']
const MAX_THUMBNAIL_BYTES = 10 * 1024 * 1024
const MAX_SCREENSHOT_BYTES = 25 * 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 15_000

const startsWith = (bytes: Uint8Array, prefix: number[], offset = 0): boolean =>
  bytes.length >= offset + prefix.length && prefix.every((b, i) => bytes[offset + i] === b)
const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0))

export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg'
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'gif'
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'webp'
  return null
}

function writeMedia(root: string, folder: string, name: string, bytes: Uint8Array): string {
  mkdirSync(join(root, folder), { recursive: true })
  const relativePath = `${folder}/${name}`
  writeFileSync(join(root, relativePath), bytes)
  return relativePath
}

/** The whole body, or `null` once it passes `maxBytes`, cancelling the rest of the download. */
async function readBytesCapped(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  if (!response.body) return new Uint8Array()
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.length
    if (received > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

export async function downloadImage(
  url: string,
  fetch: Fetcher,
  root: string,
  name: string
): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })
    if (!response.ok) return null
    const declared = Number(response.headers.get('content-length'))
    if (declared > MAX_THUMBNAIL_BYTES) return null
    const bytes = await readBytesCapped(response, MAX_THUMBNAIL_BYTES)
    if (!bytes) return null
    const type = sniffImageType(bytes)
    if (!type) return null
    return writeMedia(root, 'thumbnails', `${name}.${type}`, bytes)
  } catch {
    return null
  }
}

/** Saves image bytes the app made itself, such as a page screenshot, as a save's thumbnail. */
export function writeThumbnail(bytes: Uint8Array, root: string, name: string): string | null {
  if (bytes.length > MAX_THUMBNAIL_BYTES) return null
  const type = sniffImageType(bytes)
  return type ? writeMedia(root, 'thumbnails', `${name}.${type}`, bytes) : null
}

export function writeScreenshot(bytes: Uint8Array, root: string): string | null {
  if (bytes.length > MAX_SCREENSHOT_BYTES) return null
  const type = sniffImageType(bytes)
  if (!type) return null
  return writeMedia(root, 'screenshots', `${randomUUID()}.${type}`, bytes)
}

export function resolveMediaPath(root: string, relativePath: string): string | null {
  if (isAbsolute(relativePath)) return null
  const normalized = normalize(relativePath)
  const [folder, ...rest] = normalized.split(sep)
  if (!MEDIA_FOLDERS.includes(folder) || rest.length === 0 || rest.includes('..')) return null
  return join(root, normalized)
}

export function deleteMedia(root: string, relativePath: string): void {
  const path = resolveMediaPath(root, relativePath)
  if (path) rmSync(path, { force: true })
}
