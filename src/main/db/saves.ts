import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { CreateLinkResult, Platform, Save } from '@shared/types'
import { parseLink, type ParsedLink } from '../links/parseLink'
import { detectPlatform } from '../links/platform'

export interface SavesRepo {
  createLink(input: { url: string; note: string }): CreateLinkResult
  list(): Save[]
  get(id: string): Save | null
}

interface SaveRow {
  id: string
  kind: Save['kind']
  url: string | null
  platform: Platform
  note: string
  title: string | null
  author: string | null
  thumbnail_path: string | null
  status: Save['status']
  done: number
  created_at: string
  updated_at: string
}

const COLUMNS =
  'id, kind, url, platform, note, title, author, thumbnail_path, status, done, created_at, updated_at'

function toSave(row: SaveRow): Save {
  return {
    id: row.id,
    kind: row.kind,
    url: row.url,
    platform: row.platform,
    note: row.note,
    title: row.title,
    author: row.author,
    thumbnailPath: row.thumbnail_path,
    status: row.status,
    done: row.done === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function createSavesRepo(
  db: Database.Database,
  now: () => Date = () => new Date()
): SavesRepo {
  const byId = db.prepare<[string], SaveRow>(`SELECT ${COLUMNS} FROM saves WHERE id = ?`)
  const byNormalizedUrl = db.prepare<[string], SaveRow>(
    `SELECT ${COLUMNS} FROM saves WHERE normalized_url = ?`
  )
  const all = db.prepare<[], SaveRow>(
    `SELECT ${COLUMNS} FROM saves ORDER BY created_at DESC, rowid DESC`
  )
  const insert = db.prepare(
    `INSERT INTO saves (id, kind, url, normalized_url, platform, note, status, created_at, updated_at)
     VALUES (@id, 'link', @url, @normalizedUrl, @platform, @note, 'ready', @at, @at)`
  )
  const setNote = db.prepare('UPDATE saves SET note = ?, updated_at = ? WHERE id = ?')

  function get(id: string): Save | null {
    const row = byId.get(id)
    return row ? toSave(row) : null
  }

  function write(link: ParsedLink, note: string): CreateLinkResult {
    const at = now().toISOString()

    const existing = byNormalizedUrl.get(link.normalizedUrl)
    if (existing) {
      if (!existing.note && note) setNote.run(note, at, existing.id)
      return { ok: true, save: get(existing.id)!, duplicate: true }
    }

    const id = randomUUID()
    insert.run({
      id,
      url: link.url,
      normalizedUrl: link.normalizedUrl,
      platform: detectPlatform(link.url),
      note,
      at
    })
    return { ok: true, save: get(id)!, duplicate: false }
  }

  return {
    get,
    list: () => all.all().map(toSave),
    createLink({ url, note }) {
      const link = parseLink(url)
      if (!link) return { ok: false, error: 'invalid_url' }
      try {
        return write(link, note.trim())
      } catch (error) {
        // A full disk or locked file must reach the save window as a message, not a dead Enter key.
        console.error('Saving a link failed', error)
        return { ok: false, error: 'failed' }
      }
    }
  }
}
