import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MIGRATIONS, openDatabase } from '../db/database'
import { createFoldersRepo } from '../db/folders'
import { createSavesRepo } from '../db/saves'
import { exportLibrary } from './export'
import { importLibrary } from './import'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])

let home: string
let elsewhere: string
let out: string
let db: Database.Database

function link(target: Database.Database, url: string, note = ''): string {
  const r = createSavesRepo(target).createLink({ url, note })
  if (!r.ok) throw new Error('save failed')
  return r.save.id
}

function screenshot(root: string, target: Database.Database, name: string): string {
  mkdirSync(join(root, 'screenshots'), { recursive: true })
  writeFileSync(join(root, 'screenshots', name), PNG)
  const r = createSavesRepo(target).createScreenshot({
    url: '',
    note: 'a shot',
    screenshotPath: `screenshots/${name}`
  })
  if (!r.ok) throw new Error('screenshot failed')
  return r.save.id
}

async function exported(build: (other: Database.Database) => void): Promise<string> {
  const other = openDatabase(join(elsewhere, 'library.db'))
  build(other)
  const folder = await exportLibrary({
    db: other,
    mediaRoot: elsewhere,
    destination: out,
    now: new Date(2026, 10, 15, 12)
  })
  other.close()
  return folder
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'sap-home-'))
  elsewhere = mkdtempSync(join(tmpdir(), 'sap-other-'))
  out = mkdtempSync(join(tmpdir(), 'sap-out-'))
  db = openDatabase(join(home, 'library.db'))
})

afterEach(() => {
  db.close()
  for (const dir of [home, elsewhere, out]) rmSync(dir, { recursive: true, force: true })
})

const run = (source: string): ReturnType<typeof importLibrary> =>
  importLibrary({ db, mediaRoot: home, source })

describe('importLibrary', () => {
  it('adds new saves with their data and skips known links', async () => {
    link(db, 'https://example.com/known')
    const source = await exported((other) => {
      link(other, 'https://example.com/known')
      const id = link(other, 'https://example.com/new', 'my note')
      other.prepare("UPDATE saves SET summary = 'S', status = 'ready' WHERE id = ?").run(id)
    })
    expect(await run(source)).toMatchObject({ ok: true, added: 1, skipped: 1 })
    const saves = createSavesRepo(db).list()
    expect(saves).toHaveLength(2)
    expect(saves.find((save) => save.url === 'https://example.com/new')).toMatchObject({
      note: 'my note',
      summary: 'S',
      status: 'ready'
    })
  })

  it('importing your own export adds nothing', async () => {
    link(db, 'https://example.com/a')
    screenshot(home, db, 'mine.png')
    const source = await exportLibrary({
      db,
      mediaRoot: home,
      destination: out,
      now: new Date(2026, 10, 15, 12)
    })
    expect(await run(source)).toMatchObject({ ok: true, added: 0, skipped: 2 })
    expect(createSavesRepo(db).list()).toHaveLength(2)
  })

  it('brings back a deleted save with its image', async () => {
    const id = screenshot(home, db, 'shot.png')
    const source = await exportLibrary({
      db,
      mediaRoot: home,
      destination: out,
      now: new Date(2026, 10, 15, 12)
    })
    createSavesRepo(db).delete(id)
    rmSync(join(home, 'screenshots/shot.png'))
    expect(await run(source)).toMatchObject({ ok: true, added: 1, skipped: 0 })
    expect(createSavesRepo(db).get(id)?.screenshotPath).toBe('screenshots/shot.png')
    expect(new Uint8Array(readFileSync(join(home, 'screenshots/shot.png')))).toEqual(PNG)
  })

  it('copies only the images of saves it adds', async () => {
    const source = await exported((other) => {
      screenshot(elsewhere, other, 'new.png')
    })
    mkdirSync(join(source, 'screenshots'), { recursive: true })
    writeFileSync(join(source, 'screenshots/stray.png'), PNG)
    await run(source)
    expect(existsSync(join(home, 'screenshots/new.png'))).toBe(true)
    expect(existsSync(join(home, 'screenshots/stray.png'))).toBe(false)
  })

  it('a missing image leaves the save without it', async () => {
    const source = await exported((other) => {
      screenshot(elsewhere, other, 'gone.png')
    })
    rmSync(join(source, 'screenshots/gone.png'))
    expect(await run(source)).toMatchObject({ ok: true, added: 1 })
    expect(createSavesRepo(db).list()[0].screenshotPath).toBeNull()
  })

  it('merges folders by name and files saves matched by link', async () => {
    const known = link(db, 'https://example.com/known')
    createFoldersRepo(db).create('Recipes')
    const source = await exported((other) => {
      const folders = createFoldersRepo(other)
      const recipes = folders.create('recipes')
      const art = folders.create('Art')
      if (!recipes.ok || !art.ok) throw new Error('folders failed')
      const a = link(other, 'https://example.com/known')
      const b = link(other, 'https://example.com/new')
      folders.add(recipes.folder.id, [a, b])
      folders.add(art.folder.id, [b])
    })
    await run(source)
    const folders = createFoldersRepo(db).list()
    expect(folders.map((folder) => folder.name)).toEqual(['Art', 'Recipes'])
    const saves = createSavesRepo(db)
    const added = saves.list().find((save) => save.url === 'https://example.com/new')!
    expect(saves.get(known)?.folderIds).toEqual([folders[1].id])
    expect(added.folderIds.sort()).toEqual([folders[0].id, folders[1].id].sort())
  })

  it('reports saves still processing so they can be queued', async () => {
    const source = await exported((other) => {
      link(other, 'https://example.com/pending')
    })
    const result = await run(source)
    expect(result.ok && result.processing).toHaveLength(1)
  })

  it('upgrades an export from an older version', async () => {
    const old = join(elsewhere, 'old')
    mkdirSync(old)
    const raw = new Database(join(old, 'library.db'))
    raw.exec(MIGRATIONS[0])
    raw.pragma('user_version = 1')
    raw
      .prepare(
        `INSERT INTO saves (id, kind, url, normalized_url, platform, status, created_at, updated_at)
         VALUES ('old1', 'link', 'https://example.com/old', 'https://example.com/old', 'web',
           'ready', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`
      )
      .run()
    raw.close()
    expect(await run(old)).toMatchObject({ ok: true, added: 1 })
    expect(createSavesRepo(db).get('old1')?.url).toBe('https://example.com/old')
    const after = new Database(join(old, 'library.db'), { readonly: true })
    expect(after.pragma('user_version', { simple: true })).toBe(1)
    after.close()
  })

  it('refuses an export from a newer version', async () => {
    const source = await exported(() => {})
    const raw = new Database(join(source, 'library.db'))
    raw.pragma(`user_version = ${MIGRATIONS.length + 1}`)
    raw.close()
    expect(await run(source)).toEqual({ ok: false, error: 'newer' })
  })

  it('refuses a folder that is not an export', async () => {
    expect(await run(out)).toEqual({ ok: false, error: 'not_export' })
    writeFileSync(join(out, 'library.db'), 'not a database')
    expect(await run(out)).toEqual({ ok: false, error: 'not_export' })
  })
})
