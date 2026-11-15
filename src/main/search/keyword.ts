import type Database from 'better-sqlite3'

const COMMON_WORDS = new Set(
  (
    'a an and are as at be by for from how i in is it of on or that the this to was what when ' +
    'where which while who with'
  ).split(' ')
)
const WORD = /[\p{L}\p{M}\p{N}]+/gu
// Columns in saves_fts order: title, note, tags, summary, then the rest.
const RANK = 'bm25(saves_fts, 5, 4, 3, 2, 1, 1, 1, 1)'
const DEFAULT_LIMIT = 200

const words = (text: string): string[] => (text.toLowerCase().match(WORD) ?? []).slice(0, 32)

/**
 * The FTS5 query for what someone typed: any remaining word, the last one also as a prefix.
 * Every word is quoted, so nothing typed is read as FTS5 syntax.
 */
export function toMatchQuery(text: string): string | null {
  const kept = words(text).filter((word) => !COMMON_WORDS.has(word))
  if (kept.length === 0) return null
  return kept.map((word, i) => `"${word}"${i === kept.length - 1 ? '*' : ''}`).join(' OR ')
}

export function createKeywordSearch(db: Database.Database): {
  search(query: string, limit?: number): string[]
} {
  const matching = db.prepare<[string, number], { id: string }>(
    `SELECT s.id FROM saves_fts JOIN saves s ON s.rowid = saves_fts.rowid
     WHERE saves_fts MATCH ? ORDER BY ${RANK} LIMIT ?`
  )

  return {
    search(query, limit = DEFAULT_LIMIT) {
      const match = toMatchQuery(query)
      if (!match) return []
      const all = words(query)
      // A save holding the whole query as a phrase beats any scattered match.
      const phrase = all.length > 1 ? matching.all(`"${all.join(' ')}"`, limit) : []
      const ids = new Set(phrase.map((row) => row.id))
      for (const row of matching.all(match, limit)) ids.add(row.id)
      return [...ids].slice(0, limit)
    }
  }
}
