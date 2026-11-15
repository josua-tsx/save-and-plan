import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { Folder, FolderNameResult } from '@shared/types'

export const MAX_FOLDER_NAME = 50

export interface FoldersRepo {
  /** By name, ignoring case. */
  list(): Folder[]
  get(id: string): Folder | null
  /** Names are trimmed, 1 to 50 characters, and unique ignoring case. */
  create(name: string): FolderNameResult
  /** Refuses an unknown folder as invalid. */
  rename(id: string, name: string): FolderNameResult
  /** Its saves stay. */
  delete(id: string): boolean
  /** Skips saves that don't exist and saves already filed. False for an unknown folder. */
  add(folderId: string, saveIds: string[]): boolean
  remove(folderId: string, saveId: string): boolean
}

interface FolderRow {
  id: string
  name: string
  created_at: string
}

const toFolder = (row: FolderRow): Folder => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at
})

export function createFoldersRepo(
  db: Database.Database,
  now: () => Date = () => new Date()
): FoldersRepo {
  const all = db.prepare<[], FolderRow>('SELECT * FROM folders ORDER BY name COLLATE NOCASE, rowid')
  const byId = db.prepare<[string], FolderRow>('SELECT * FROM folders WHERE id = ?')
  const byName = db.prepare<[string], FolderRow>('SELECT * FROM folders WHERE name = ?')
  const insert = db.prepare('INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)')
  const setName = db.prepare('UPDATE folders SET name = ? WHERE id = ?')
  const deleteFolder = db.prepare('DELETE FROM folders WHERE id = ?')
  const file = db.prepare(
    `INSERT OR IGNORE INTO folder_saves (folder_id, save_id)
     SELECT ?, id FROM saves WHERE id = ?`
  )
  const unfile = db.prepare('DELETE FROM folder_saves WHERE folder_id = ? AND save_id = ?')

  function checkName(
    name: string,
    except: string | null
  ): string | { ok: false; error: 'invalid' | 'taken' } {
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > MAX_FOLDER_NAME) return { ok: false, error: 'invalid' }
    const other = byName.get(trimmed)
    if (other && other.id !== except) return { ok: false, error: 'taken' }
    return trimmed
  }

  const get = (id: string): Folder | null => {
    const row = byId.get(id)
    return row ? toFolder(row) : null
  }

  return {
    list: () => all.all().map(toFolder),
    get,
    create(name) {
      const checked = checkName(name, null)
      if (typeof checked !== 'string') return checked
      const folder: Folder = { id: randomUUID(), name: checked, createdAt: now().toISOString() }
      insert.run(folder.id, folder.name, folder.createdAt)
      return { ok: true, folder }
    },
    rename(id, name) {
      if (!byId.get(id)) return { ok: false, error: 'invalid' }
      const checked = checkName(name, id)
      if (typeof checked !== 'string') return checked
      setName.run(checked, id)
      return { ok: true, folder: get(id)! }
    },
    delete: (id) => deleteFolder.run(id).changes > 0,
    add: db.transaction((folderId: string, saveIds: string[]): boolean => {
      if (!byId.get(folderId)) return false
      for (const saveId of saveIds) file.run(folderId, saveId)
      return true
    }),
    remove: (folderId, saveId) => unfile.run(folderId, saveId).changes > 0
  }
}
