import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Save } from '@shared/types'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import { createReadTextStep, createTextReader, type RunHelper, type TextReader } from './readText'

const HELPER = 'resources/bin/read-text'
const ROOT = '/library'

describe('createTextReader', () => {
  test("returns the helper's text", async () => {
    const run = vi.fn<RunHelper>(async () => ({ code: 0, stdout: '{"text":"Hello\\nWorld"}' }))
    expect(await createTextReader(HELPER, run)('/library/screenshots/a.png')).toBe('Hello\nWorld')
    expect(run).toHaveBeenCalledWith(HELPER, ['/library/screenshots/a.png'], 45_000)
  })

  test('an unreadable image is null', async () => {
    const run: RunHelper = async () => ({ code: 2, stdout: '' })
    expect(await createTextReader(HELPER, run)('/library/screenshots/a.png')).toBeNull()
  })

  test('other exits throw', async () => {
    const run: RunHelper = async () => ({ code: 1, stdout: '' })
    await expect(createTextReader(HELPER, run)('/library/screenshots/a.png')).rejects.toThrow()
  })

  test('a timeout throws', async () => {
    const run: RunHelper = async () => {
      throw new Error('Timed out')
    }
    await expect(createTextReader(HELPER, run)('/library/screenshots/a.png')).rejects.toThrow(
      'Timed out'
    )
  })

  test.skipIf(!existsSync(HELPER))(
    'the real helper reads text',
    async () => {
      const text = await createTextReader(HELPER)(
        join(process.cwd(), 'docs/design-references/raycast-launcher.png')
      )
      expect(text).toContain('Search for apps and commands')
    },
    60_000
  )
})

describe('the read_text step', () => {
  let saves: SavesRepo
  beforeEach(() => {
    saves = createSavesRepo(openDatabase(':memory:'))
  })

  const screenshotSave = (): Save => {
    const r = saves.createScreenshot({ url: '', note: '', screenshotPath: 'screenshots/a.png' })
    if (!r.ok) throw new Error('could not save')
    return r.save
  }
  const linkSave = (thumbnailPath?: string): Save => {
    const r = saves.createLink({ url: `https://example.com/${Math.random()}`, note: '' })
    if (!r.ok) throw new Error('could not save')
    if (thumbnailPath) saves.applyExtraction(r.save.id, { thumbnailPath })
    return saves.get(r.save.id)!
  }
  const stepWith = (readText: TextReader): ReturnType<typeof createReadTextStep> =>
    createReadTextStep({ readText, saves, mediaRoot: ROOT })

  test("stores the screenshot's text", async () => {
    const readText = vi.fn<TextReader>(async () => '  Garlic pasta\n15 minutes  ')
    const save = screenshotSave()
    expect(await stepWith(readText)(save)).toBe('done')
    expect(readText).toHaveBeenCalledWith(join(ROOT, 'screenshots/a.png'))
    expect(saves.get(save.id)?.extractedText).toBe('Garlic pasta\n15 minutes')
  })

  test('uses the thumbnail when there is no screenshot', async () => {
    const readText = vi.fn<TextReader>(async () => 'Title card')
    const save = linkSave('thumbnails/x.jpg')
    expect(await stepWith(readText)(save)).toBe('done')
    expect(readText).toHaveBeenCalledWith(join(ROOT, 'thumbnails/x.jpg'))
  })

  test('no image is done and reads nothing', async () => {
    const readText = vi.fn<TextReader>()
    expect(await stepWith(readText)(linkSave())).toBe('done')
    expect(readText).not.toHaveBeenCalled()
  })

  test('unreadable is done, since reading again gives the same result', async () => {
    expect(await stepWith(async () => null)(screenshotSave())).toBe('done')
  })

  test('no text is done and stores nothing', async () => {
    const save = screenshotSave()
    expect(await stepWith(async () => '   ')(save)).toBe('done')
    expect(saves.get(save.id)?.extractedText).toBeNull()
  })

  test('long text is cut to 5000 characters', async () => {
    const save = screenshotSave()
    await stepWith(async () => 'x'.repeat(9000))(save)
    expect(saves.get(save.id)?.extractedText).toHaveLength(5000)
  })
})
