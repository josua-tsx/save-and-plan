import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { fakeResponse } from '../extract/testing'
import type { Fetcher } from '../extract/types'
import {
  deleteMedia,
  downloadImage,
  resolveMediaPath,
  sniffImageType,
  writeScreenshot,
  writeThumbnail
} from './files'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
const GIF = new TextEncoder().encode('GIF89a......')
const WEBP = new Uint8Array([
  ...new TextEncoder().encode('RIFF'),
  0,
  0,
  0,
  0,
  ...new TextEncoder().encode('WEBPVP8 ')
])
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'sap-media-'))
})

const serving =
  (body: Uint8Array<ArrayBuffer>, status = 200): Fetcher =>
  async () =>
    fakeResponse(body, { status, contentType: 'image/png' })

test('sniffs the four image types', () => {
  expect(sniffImageType(PNG)).toBe('png')
  expect(sniffImageType(JPEG)).toBe('jpg')
  expect(sniffImageType(GIF)).toBe('gif')
  expect(sniffImageType(WEBP)).toBe('webp')
})

test('returns null for svg and text', () => {
  expect(sniffImageType(SVG)).toBeNull()
  expect(sniffImageType(new TextEncoder().encode('hello'))).toBeNull()
  expect(sniffImageType(new Uint8Array())).toBeNull()
})

test('downloads an image to thumbnails', async () => {
  const path = await downloadImage('https://i.ytimg.com/a.jpg', serving(JPEG), root, 'save1')
  expect(path).toBe('thumbnails/save1.jpg')
  expect(new Uint8Array(readFileSync(join(root, path!)))).toEqual(JPEG)
})

test('rejects svg and oversize images', async () => {
  expect(await downloadImage('https://x.test/a.png', serving(SVG), root, 'a')).toBeNull()
  const huge = new Uint8Array(11 * 1024 * 1024)
  huge.set(PNG)
  expect(await downloadImage('https://x.test/b.png', serving(huge), root, 'b')).toBeNull()
  expect(existsSync(join(root, 'thumbnails')) ? readdirSync(join(root, 'thumbnails')) : []).toEqual(
    []
  )
})

test('stops downloading an undeclared body at the cap', async () => {
  const chunk = new Uint8Array(1024 * 1024)
  chunk.set(PNG)
  let pulled = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled >= 50) return controller.close()
      pulled++
      controller.enqueue(chunk)
    }
  })
  const fetch: Fetcher = async () => new Response(stream, { status: 200 })
  expect(await downloadImage('https://x.test/big.png', fetch, root, 'big')).toBeNull()
  expect(pulled).toBeLessThanOrEqual(12)
})

test('a failed download gives null', async () => {
  expect(await downloadImage('https://x.test/a.png', serving(PNG, 404), root, 'a')).toBeNull()
  const offline: Fetcher = async () => {
    throw new TypeError('fetch failed')
  }
  expect(await downloadImage('https://x.test/a.png', offline, root, 'a')).toBeNull()
})

test('writes page screenshot bytes as the save thumbnail', () => {
  expect(writeThumbnail(JPEG, root, 'save1')).toBe('thumbnails/save1.jpg')
  expect(new Uint8Array(readFileSync(join(root, 'thumbnails/save1.jpg')))).toEqual(JPEG)
  expect(writeThumbnail(SVG, root, 'save2')).toBeNull()
})

test('writes a screenshot with a uuid name', () => {
  const path = writeScreenshot(PNG, root)
  expect(path).toMatch(/^screenshots\/[0-9a-f-]{36}\.png$/)
  expect(existsSync(join(root, path!))).toBe(true)
  expect(writeScreenshot(SVG, root)).toBeNull()
})

test('deleteMedia removes a file and ignores a missing one', () => {
  const path = writeScreenshot(PNG, root)!
  deleteMedia(root, path)
  expect(existsSync(join(root, path))).toBe(false)
  expect(() => deleteMedia(root, path)).not.toThrow()
  expect(() => deleteMedia(root, '../outside')).not.toThrow()
})

test('resolveMediaPath refuses to leave the folder', () => {
  expect(resolveMediaPath(root, 'thumbnails/a.jpg')).toBe(join(root, 'thumbnails', 'a.jpg'))
  expect(resolveMediaPath(root, 'screenshots/b.png')).toBe(join(root, 'screenshots', 'b.png'))
  for (const bad of [
    '../library.db',
    'thumbnails/../../x',
    '/etc/passwd',
    'library.db',
    'thumbnails'
  ]) {
    expect(resolveMediaPath(root, bad)).toBeNull()
  }
})
