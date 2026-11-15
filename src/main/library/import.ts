import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import Database from 'better-sqlite3'
import { MIGRATIONS, openDatabase } from '../db/database'
import { resolveMediaPath } from '../media/files'

export type ImportResult =
  | { ok: true; added: number; skipped: number; processing: string[] }
  | { ok: false; error: 'not_export' | 'newer' }

const IMAGE_COLUMNS = ['screenshot_path', 'thumbnail_path'] as const

interface Incoming {
  id: string
  status: string
  screenshot_path: string | null
  thumbnail_path: string | null
}

function exportVersion(path: string): number | 'not_export' {
  try {
    const db = new Database(path, { readonly: true, fileMustExist: true })
    try {
      const saves = db
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'saves'")
        .get()
      return saves ? (db.pragma('user_version', { simple: true }) as number) : 'not_export'
    } finally {
      db.close()
    }
  } catch {
    return 'not_export'
  }
}

/**
 * Adds the export's saves that aren't in the library, by ID or by link, with their images and
 * folders. Plans stay behind. Never changes a save already here, except to file it in a folder.
 */
export async function importLibrary(deps: {
  db: Database.Database
  mediaRoot: string
  source: string
}): Promise<ImportResult> {
  const { db, mediaRoot, source } = deps
  const version = exportVersion(join(source, 'library.db'))
  if (version === 'not_export') return { ok: false, error: 'not_export' }
  if (version > MIGRATIONS.length) return { ok: false, error: 'newer' }

  // Migrated in a copy, so the export folder is never written to.
  const scratch = await mkdtemp(join(tmpdir(), 'sap-import-'))
  const copied: string[] = []
  const alias = `import_${randomUUID().replaceAll('-', '')}`
  try {
    const copyPath = join(scratch, 'library.db')
    await copyFile(join(source, 'library.db'), copyPath)
    openDatabase(copyPath).close()
    db.prepare('ATTACH DATABASE ? AS ' + alias).run(copyPath)
    try {
      const fresh = db
        .prepare<[], Incoming>(
          `SELECT id, status, screenshot_path, thumbnail_path FROM ${alias}.saves s
           WHERE NOT EXISTS (SELECT 1 FROM main.saves m WHERE m.id = s.id)
             AND (s.normalized_url IS NULL OR NOT EXISTS (
               SELECT 1 FROM main.saves m WHERE m.normalized_url = s.normalized_url))
           ORDER BY s.created_at`
        )
        .all()
      const total = (db.prepare(`SELECT count(*) AS n FROM ${alias}.saves`).get() as { n: number })
        .n

      const missing = new Map<string, Set<(typeof IMAGE_COLUMNS)[number]>>()
      for (const save of fresh) {
        for (const column of IMAGE_COLUMNS) {
          const relative = save[column]
          if (!relative) continue
          const from = resolveMediaPath(source, relative)
          const to = resolveMediaPath(mediaRoot, relative)
          if (to && existsSync(to)) continue
          if (!from || !to || !existsSync(from)) {
            missing.set(save.id, (missing.get(save.id) ?? new Set()).add(column))
            continue
          }
          await mkdir(dirname(to), { recursive: true })
          await copyFile(from, to)
          copied.push(to)
        }
      }

      const columns = (db.prepare('PRAGMA main.table_info(saves)').all() as { name: string }[])
        .map((column) => column.name)
        .join(', ')
      const insert = db.prepare(
        `INSERT INTO main.saves (${columns}) SELECT ${columns} FROM ${alias}.saves WHERE id = ?`
      )
      const clearImage = Object.fromEntries(
        IMAGE_COLUMNS.map((column) => [
          column,
          db.prepare(`UPDATE main.saves SET ${column} = NULL WHERE id = ?`)
        ])
      )

      db.transaction(() => {
        for (const save of fresh) {
          insert.run(save.id)
          for (const column of missing.get(save.id) ?? []) clearImage[column].run(save.id)
        }
        db.exec(
          `INSERT INTO main.folders (id, name, created_at)
           SELECT id, name, created_at FROM ${alias}.folders f
           WHERE NOT EXISTS (SELECT 1 FROM main.folders m WHERE m.name = f.name)
             AND NOT EXISTS (SELECT 1 FROM main.folders m WHERE m.id = f.id)`
        )
        db.exec(
          `INSERT OR IGNORE INTO main.folder_saves (folder_id, save_id)
           SELECT mf.id, ms.id
           FROM ${alias}.folder_saves fs
           JOIN ${alias}.folders f ON f.id = fs.folder_id
           JOIN main.folders mf ON mf.id = f.id OR mf.name = f.name
           JOIN ${alias}.saves s ON s.id = fs.save_id
           JOIN main.saves ms ON ms.id = s.id
             OR (s.normalized_url IS NOT NULL AND ms.normalized_url = s.normalized_url)`
        )
      })()

      return {
        ok: true,
        added: fresh.length,
        skipped: total - fresh.length,
        processing: fresh.filter((save) => save.status === 'processing').map((save) => save.id)
      }
    } finally {
      db.prepare('DETACH DATABASE ' + alias).run()
    }
  } catch (error) {
    await Promise.all(copied.map((path) => rm(path, { force: true }).catch(() => {})))
    throw error
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {})
  }
}
