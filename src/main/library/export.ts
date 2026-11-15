import { existsSync } from 'node:fs'
import { cp, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, relative, resolve, isAbsolute } from 'node:path'
import Database from 'better-sqlite3'
import { dayLabel, localDay } from '@shared/days'
import { localTime } from '@shared/times'

const IMAGE_FOLDERS = ['screenshots', 'thumbnails']
// Encrypted with this Mac's Keychain, so useless anywhere else.
const KEY_SETTINGS = ['gemini.key', 'gemini.keyRejected']

function readme(now: Date): string {
  return `Save and Plan library export, made ${dayLabel(localDay(now))} at ${localTime(now)}.

To restore it on a Mac:
1. Quit Save and Plan from its menu bar icon.
2. Open ~/Library/Application Support/Save and Plan in Finder (Go > Go to Folder).
3. Copy library.db, screenshots, and thumbnails from this folder into it, replacing what's there.
4. Open Save and Plan, then add your Gemini key again in Settings. The key isn't included in exports.
`
}

function isInside(folder: string, root: string): boolean {
  const path = relative(resolve(root), resolve(folder))
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

function freeName(destination: string, now: Date): string {
  const base = `Save and Plan export ${localDay(now)} ${localTime(now).replace(':', '.')}`
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`
    if (!existsSync(join(destination, name)) && !existsSync(join(destination, `${name}.partial`))) {
      return join(destination, name)
    }
  }
}

/** Writes the database, images, and restore steps to a new folder in `destination`. */
export async function exportLibrary(deps: {
  db: Database.Database
  mediaRoot: string
  destination: string
  now: Date
}): Promise<string> {
  const { db, mediaRoot, destination, now } = deps
  if (isInside(destination, mediaRoot)) {
    throw new Error("The export folder is inside the app's data folder")
  }
  const folder = freeName(destination, now)
  const partial = `${folder}.partial`
  await mkdir(partial)
  try {
    const copyPath = join(partial, 'library.db')
    db.prepare('VACUUM INTO ?').run(copyPath)
    const copy = new Database(copyPath)
    try {
      copy
        .prepare(`DELETE FROM settings WHERE key IN (${KEY_SETTINGS.map(() => '?').join(', ')})`)
        .run(...KEY_SETTINGS)
      // Clears the deleted key's bytes from free pages.
      copy.exec('VACUUM')
    } finally {
      copy.close()
    }
    for (const name of IMAGE_FOLDERS) {
      const source = join(mediaRoot, name)
      if (existsSync(source)) await cp(source, join(partial, name), { recursive: true })
    }
    await writeFile(join(partial, 'README.txt'), readme(now))
    await rename(partial, folder)
    return folder
  } catch (error) {
    await rm(partial, { recursive: true, force: true })
    throw error
  }
}
