import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../db/database'
import { createPlansRepo } from '../db/plans'
import { createSavesRepo } from '../db/saves'
import { createSettingsStore } from '../db/settings'
import { resolveMediaPath } from '../media/files'
import { exportLibrary } from './export'

const NOW = new Date(2026, 10, 15, 15, 42)
const NAME = 'Save and Plan export 2026-11-15 15.42'
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 4, 5, 6])
const KEY = 'ENCRYPTED-KEY-VALUE'

let mediaRoot: string
let destination: string
let db: Database.Database

function library(withImages = true): void {
  db = openDatabase(join(mediaRoot, 'library.db'))
  const saves = createSavesRepo(db)
  const ids = [0, 1].map((i) => {
    const r = saves.createLink({ url: `https://example.com/${i}`, note: '' })
    if (!r.ok) throw new Error('save failed')
    return r.save.id
  })
  createSettingsStore(db).set('gemini.key', KEY)
  createSettingsStore(db).set('gemini.keyRejected', '1')
  const plans = createPlansRepo(db, saves, () => new Date(2026, 10, 15, 9))
  const plan = plans.create({
    name: 'Week',
    startDay: '2026-11-15',
    endDay: '2026-11-16',
    dailyMinutes: null,
    reminderTime: '09:00',
    saveIds: ids
  })
  if (!plan.ok) throw new Error('plan failed')
  if (!withImages) return
  mkdirSync(join(mediaRoot, 'screenshots'))
  mkdirSync(join(mediaRoot, 'thumbnails'))
  writeFileSync(join(mediaRoot, 'screenshots/a.png'), PNG)
  writeFileSync(join(mediaRoot, 'thumbnails/b.jpg'), JPEG)
  saves.applyExtraction(ids[0], { thumbnailPath: 'thumbnails/b.jpg' })
  const shot = saves.createScreenshot({ url: '', note: '', screenshotPath: 'screenshots/a.png' })
  if (!shot.ok) throw new Error('screenshot failed')
}

beforeEach(() => {
  mediaRoot = mkdtempSync(join(tmpdir(), 'sap-library-'))
  destination = mkdtempSync(join(tmpdir(), 'sap-export-'))
})

afterEach(() => {
  db?.close()
  const thumb = join(mediaRoot, 'thumbnails/b.jpg')
  if (existsSync(thumb)) chmodSync(thumb, 0o644)
})

const run = (now = NOW, to = destination): Promise<string> =>
  exportLibrary({ db, mediaRoot, destination: to, now })

describe('exportLibrary', () => {
  it('exports the database, images, and readme', async () => {
    library()
    const folder = await run()
    expect(folder).toBe(join(destination, NAME))
    expect(readdirSync(destination)).toEqual([NAME])
    expect(readdirSync(folder).sort()).toEqual([
      'README.txt',
      'library.db',
      'screenshots',
      'thumbnails'
    ])
    expect(new Uint8Array(readFileSync(join(folder, 'screenshots/a.png')))).toEqual(PNG)
    expect(new Uint8Array(readFileSync(join(folder, 'thumbnails/b.jpg')))).toEqual(JPEG)
    expect(readFileSync(join(folder, 'README.txt'), 'utf8')).toContain(
      'Save and Plan library export, made Sun, Nov 15 at 15:42.'
    )
  })

  it('the export has no Gemini key', async () => {
    library()
    const folder = await run()
    expect(readFileSync(join(folder, 'library.db')).includes(KEY)).toBe(false)
    const copy = openDatabase(join(folder, 'library.db'))
    const settings = createSettingsStore(copy)
    expect(settings.get('gemini.key')).toBeNull()
    expect(settings.get('gemini.keyRejected')).toBeNull()
    copy.close()
    expect(createSettingsStore(db).get('gemini.key')).toBe(KEY)
  })

  it('a restored copy has the library', async () => {
    library()
    const folder = await run()
    const fresh = mkdtempSync(join(tmpdir(), 'sap-restore-'))
    for (const entry of readdirSync(folder)) {
      cpSync(join(folder, entry), join(fresh, entry), { recursive: true })
    }
    const restored = openDatabase(join(fresh, 'library.db'))
    const saves = createSavesRepo(restored)
    const all = saves.list()
    expect(all).toHaveLength(3)
    const shot = all.find((save) => save.kind === 'screenshot')!
    expect(existsSync(resolveMediaPath(fresh, shot.screenshotPath!)!)).toBe(true)
    const count = restored.prepare('SELECT count(*) AS n FROM plan_items').get() as { n: number }
    expect(count.n).toBe(2)
    restored.close()
  })

  it('a second export the same minute gets a new name', async () => {
    library()
    await run()
    const second = await run()
    expect(second).toBe(join(destination, `${NAME} 2`))
    expect(readdirSync(destination).sort()).toEqual([NAME, `${NAME} 2`])
    expect(existsSync(join(second, 'screenshots/a.png'))).toBe(true)
  })

  it('refuses a folder inside the data folder', async () => {
    library()
    const inside = join(mediaRoot, 'screenshots')
    await expect(run(NOW, inside)).rejects.toThrow("inside the app's data folder")
    await expect(run(NOW, mediaRoot)).rejects.toThrow("inside the app's data folder")
    expect(readdirSync(inside)).toEqual(['a.png'])
  })

  it('refuses a symlink into the data folder', async () => {
    library()
    const link = join(destination, 'shortcut')
    symlinkSync(mediaRoot, link)
    await expect(run(NOW, link)).rejects.toThrow("inside the app's data folder")
    expect(readdirSync(destination)).toEqual(['shortcut'])
  })

  it('a failed copy leaves no export folder', async () => {
    library()
    chmodSync(join(mediaRoot, 'thumbnails/b.jpg'), 0o000)
    await expect(run()).rejects.toThrow()
    expect(readdirSync(destination)).toEqual([])
  })

  it('exports a library with no images', async () => {
    library(false)
    const folder = await run()
    expect(readdirSync(folder).sort()).toEqual(['README.txt', 'library.db'])
  })
})
