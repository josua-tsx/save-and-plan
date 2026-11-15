import Database from 'better-sqlite3'

// Append only. A migration that has shipped is never edited.
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE saves (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('link','screenshot')),
    url TEXT,
    normalized_url TEXT,
    platform TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    title TEXT,
    author TEXT,
    caption TEXT,
    transcript TEXT,
    duration_seconds INTEGER,
    extracted_text TEXT,
    image_description TEXT,
    summary TEXT,
    tags TEXT,
    embedding BLOB,
    thumbnail_path TEXT,
    screenshot_path TEXT,
    status TEXT NOT NULL CHECK (status IN ('processing','ready','partial')),
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX saves_normalized_url ON saves(normalized_url) WHERE normalized_url IS NOT NULL;
  CREATE INDEX saves_created_at ON saves(created_at DESC);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
  `
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY,
    save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
    step TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending','running','done','empty','failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    run_after TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX jobs_due ON jobs(status, run_after);
  CREATE INDEX jobs_save ON jobs(save_id);
  -- Saves from before background processing existed get processed once.
  UPDATE saves SET status = 'processing' WHERE kind = 'link' AND status = 'ready';
  `,
  `
  -- Saves from before AI processing existed run through every step once.
  UPDATE saves SET status = 'processing' WHERE summary IS NULL;
  `
]

export function openDatabase(filePath: string): Database.Database {
  const db = new Database(filePath)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = FULL')
  db.pragma('foreign_keys = ON')

  const applied = db.pragma('user_version', { simple: true }) as number
  for (let version = applied; version < MIGRATIONS.length; version++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[version])
      db.pragma(`user_version = ${version + 1}`)
    })()
  }
  return db
}
