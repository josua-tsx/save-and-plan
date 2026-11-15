import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { CreateSaveResult, Platform, Save } from '@shared/types'
import { parseLink, type ParsedLink } from '../links/parseLink'
import { detectPlatform } from '../links/platform'

/** Fields extraction fills in. Each given field overwrites; omitted ones keep their value. */
export interface SaveFields {
  title?: string
  author?: string
  caption?: string
  durationSeconds?: number
  thumbnailPath?: string
  extractedText?: string
  imageDescription?: string
  summary?: string
  tags?: string[]
}

/** `noteAdded`: a duplicate whose empty note was just filled. */
export type CreateLinkResult = CreateSaveResult & { noteAdded?: boolean }
export type CreateScreenshotResult = CreateLinkResult & { attached?: boolean }

export interface SavesRepo {
  createLink(input: { url: string; note: string }): CreateLinkResult
  createScreenshot(input: {
    url: string
    note: string
    screenshotPath: string
  }): CreateScreenshotResult
  applyExtraction(id: string, fields: SaveFields): void
  setStatus(id: string, status: Save['status']): void
  setEmbedding(id: string, vector: Float32Array, hash: string): void
  /** The hash of the text the stored embedding was made from, or null. */
  embeddingHash(id: string): string | null
  embeddings(): { id: string; vector: Float32Array }[]
  /** Saves done processing that have no embedding. */
  withoutEmbedding(): string[]
  /** Saves done processing that have an image but no description of it. */
  withoutDescription(): string[]
  list(): Save[]
  get(id: string): Save | null
  /** Trims both. An empty title goes back to the extracted one. Null when the save is gone. */
  edit(id: string, change: { title?: string; note?: string }): Save | null
  /** Removes the save, its plan items, and its jobs. Returns its image paths, or null if gone. */
  delete(id: string): string[] | null
}

interface SaveRow {
  id: string
  kind: Save['kind']
  url: string | null
  platform: Platform
  note: string
  title: string | null
  author: string | null
  caption: string | null
  duration_seconds: number | null
  thumbnail_path: string | null
  screenshot_path: string | null
  extracted_text: string | null
  image_description: string | null
  summary: string | null
  tags: string | null
  status: Save['status']
  done: number
  planned: number
  folder_ids: string
  created_at: string
  updated_at: string
}

// The saves.done column is unused: a save is done when any of its plan items is.
const COLUMNS =
  'id, kind, url, platform, note, title, author, caption, duration_seconds, thumbnail_path, ' +
  'screenshot_path, extracted_text, image_description, summary, tags, status, ' +
  'EXISTS (SELECT 1 FROM plan_items p WHERE p.save_id = saves.id AND p.done = 1) AS done, ' +
  'EXISTS (SELECT 1 FROM plan_items p WHERE p.save_id = saves.id AND EXISTS ' +
  '(SELECT 1 FROM plan_items o WHERE o.plan_id = p.plan_id AND o.done = 0)) AS planned, ' +
  '(SELECT json_group_array(f.folder_id) FROM folder_saves f WHERE f.save_id = saves.id) ' +
  'AS folder_ids, created_at, updated_at'

function parseTags(text: string | null): string[] {
  if (!text) return []
  try {
    const tags: unknown = JSON.parse(text)
    return Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string') : []
  } catch {
    return []
  }
}

function toSave(row: SaveRow): Save {
  return {
    id: row.id,
    kind: row.kind,
    url: row.url,
    platform: row.platform,
    note: row.note,
    title: row.title,
    author: row.author,
    caption: row.caption,
    durationSeconds: row.duration_seconds,
    thumbnailPath: row.thumbnail_path,
    screenshotPath: row.screenshot_path,
    extractedText: row.extracted_text,
    imageDescription: row.image_description,
    summary: row.summary,
    tags: parseTags(row.tags),
    status: row.status,
    done: row.done === 1,
    planned: row.planned === 1,
    folderIds: JSON.parse(row.folder_ids) as string[],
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
    `INSERT INTO saves (id, kind, url, normalized_url, platform, note, screenshot_path, status,
       created_at, updated_at)
     VALUES (@id, @kind, @url, @normalizedUrl, @platform, @note, @screenshotPath, 'processing',
       @at, @at)`
  )
  const setNote = db.prepare('UPDATE saves SET note = ?, updated_at = ? WHERE id = ?')
  const setScreenshot = db.prepare(
    'UPDATE saves SET screenshot_path = ?, updated_at = ? WHERE id = ?'
  )
  const extraction = db.prepare(
    `UPDATE saves SET
       title = CASE WHEN title_edited = 1 THEN title ELSE coalesce(@title, title) END,
       extracted_title = coalesce(@title, extracted_title),
       author = coalesce(@author, author),
       caption = coalesce(@caption, caption),
       duration_seconds = coalesce(@durationSeconds, duration_seconds),
       thumbnail_path = coalesce(@thumbnailPath, thumbnail_path),
       extracted_text = coalesce(@extractedText, extracted_text),
       image_description = coalesce(@imageDescription, image_description),
       summary = coalesce(@summary, summary),
       tags = coalesce(@tags, tags),
       updated_at = @at
     WHERE id = @id`
  )
  const typedTitle = db.prepare(
    'UPDATE saves SET title = ?, title_edited = 1, updated_at = ? WHERE id = ?'
  )
  const untypedTitle = db.prepare(
    'UPDATE saves SET title = extracted_title, title_edited = 0, updated_at = ? WHERE id = ?'
  )
  const remove = db.prepare('DELETE FROM saves WHERE id = ?')
  const status = db.prepare('UPDATE saves SET status = ?, updated_at = ? WHERE id = ?')
  const embedding = db.prepare('UPDATE saves SET embedding = ?, embedded_hash = ? WHERE id = ?')
  const hashOf = db.prepare<[string], { embedded_hash: string | null }>(
    'SELECT embedded_hash FROM saves WHERE id = ?'
  )
  const noEmbedding = db.prepare<[], { id: string }>(
    "SELECT id FROM saves WHERE embedding IS NULL AND status <> 'processing'"
  )
  const noDescription = db.prepare<[], { id: string }>(
    `SELECT id FROM saves WHERE image_description IS NULL AND status <> 'processing'
       AND coalesce(screenshot_path, thumbnail_path) IS NOT NULL`
  )
  const allEmbeddings = db.prepare<[], { id: string; embedding: Buffer }>(
    'SELECT id, embedding FROM saves WHERE embedding IS NOT NULL'
  )

  function get(id: string): Save | null {
    const row = byId.get(id)
    return row ? toSave(row) : null
  }

  /** Finds the save for `link`, filling its note when that is empty. */
  function existing(
    link: ParsedLink,
    note: string,
    at: string
  ): { row: SaveRow; noteAdded: boolean } | undefined {
    const row = byNormalizedUrl.get(link.normalizedUrl)
    if (!row) return undefined
    const noteAdded = !row.note && note !== ''
    if (noteAdded) setNote.run(note, at, row.id)
    return { row, noteAdded }
  }

  function insertSave(
    kind: Save['kind'],
    link: ParsedLink | null,
    note: string,
    screenshotPath: string | null,
    at: string
  ): Save {
    const id = randomUUID()
    insert.run({
      id,
      kind,
      url: link?.url ?? null,
      normalizedUrl: link?.normalizedUrl ?? null,
      platform: link ? detectPlatform(link.url) : 'other',
      note,
      screenshotPath,
      at
    })
    return get(id)!
  }

  // A full disk or locked file must reach the window as a message, not a dead Enter key.
  function guarded<T>(label: string, write: () => T): T | { ok: false; error: 'failed' } {
    try {
      return db.transaction(write)()
    } catch (error) {
      console.error(label, error)
      return { ok: false, error: 'failed' }
    }
  }

  const edit = db.transaction((id: string, change: { title?: string; note?: string }) => {
    if (!byId.get(id)) return null
    const at = now().toISOString()
    if (change.title !== undefined) {
      const title = change.title.trim()
      if (title) typedTitle.run(title, at, id)
      else untypedTitle.run(at, id)
    }
    if (change.note !== undefined) setNote.run(change.note.trim(), at, id)
    return get(id)
  })

  const deleteSave = db.transaction((id: string): string[] | null => {
    const row = byId.get(id)
    if (!row) return null
    remove.run(id)
    return [row.screenshot_path, row.thumbnail_path].filter((path): path is string => !!path)
  })

  return {
    get,
    edit,
    delete: deleteSave,
    list: () => all.all().map(toSave),
    createLink({ url, note }) {
      const link = parseLink(url)
      if (!link) return { ok: false, error: 'invalid_url' }
      return guarded('Saving a link failed', (): CreateLinkResult => {
        const at = now().toISOString()
        const found = existing(link, note.trim(), at)
        if (found) {
          return { ok: true, save: get(found.row.id)!, duplicate: true, noteAdded: found.noteAdded }
        }
        return { ok: true, save: insertSave('link', link, note.trim(), null, at), duplicate: false }
      })
    },
    createScreenshot({ url, note, screenshotPath }) {
      const link = url.trim() ? parseLink(url) : null
      if (url.trim() && !link) return { ok: false, error: 'invalid_url' }
      return guarded('Saving a screenshot failed', (): CreateScreenshotResult => {
        const at = now().toISOString()
        const found = link && existing(link, note.trim(), at)
        if (found) {
          const attached = !found.row.screenshot_path
          if (attached) setScreenshot.run(screenshotPath, at, found.row.id)
          return {
            ok: true,
            save: get(found.row.id)!,
            duplicate: true,
            attached,
            noteAdded: found.noteAdded
          }
        }
        const save = insertSave('screenshot', link, note.trim(), screenshotPath, at)
        return { ok: true, save, duplicate: false }
      })
    },
    applyExtraction(id, fields) {
      extraction.run({
        id,
        title: fields.title ?? null,
        author: fields.author ?? null,
        caption: fields.caption ?? null,
        durationSeconds: fields.durationSeconds ?? null,
        thumbnailPath: fields.thumbnailPath ?? null,
        extractedText: fields.extractedText ?? null,
        imageDescription: fields.imageDescription ?? null,
        summary: fields.summary ?? null,
        tags: fields.tags ? JSON.stringify(fields.tags) : null,
        at: now().toISOString()
      })
    },
    setStatus(id, next) {
      status.run(next, now().toISOString(), id)
    },
    setEmbedding(id, vector, hash) {
      // Float32Array uses the platform's byte order, and every Mac is little-endian.
      embedding.run(Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength), hash, id)
    },
    withoutEmbedding: () => noEmbedding.all().map((row) => row.id),
    withoutDescription: () => noDescription.all().map((row) => row.id),
    embeddingHash: (id) => hashOf.get(id)?.embedded_hash ?? null,
    embeddings: () =>
      allEmbeddings.all().map((row) => {
        // Copied, because a Buffer's offset into its pool need not be 4-byte aligned.
        const bytes = new Uint8Array(row.embedding)
        return { id: row.id, vector: new Float32Array(bytes.buffer, 0, bytes.byteLength / 4) }
      })
  }
}
