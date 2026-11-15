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
  `,
  `
  CREATE VIRTUAL TABLE saves_fts USING fts5(
    title, note, tags, summary, author, caption, extracted_text, image_description,
    content='saves', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2'
  );
  CREATE TRIGGER saves_fts_insert AFTER INSERT ON saves BEGIN
    INSERT INTO saves_fts(rowid, title, note, tags, summary, author, caption, extracted_text,
      image_description)
    VALUES (new.rowid, new.title, new.note, new.tags, new.summary, new.author, new.caption,
      new.extracted_text, new.image_description);
  END;
  CREATE TRIGGER saves_fts_delete AFTER DELETE ON saves BEGIN
    INSERT INTO saves_fts(saves_fts, rowid, title, note, tags, summary, author, caption,
      extracted_text, image_description)
    VALUES ('delete', old.rowid, old.title, old.note, old.tags, old.summary, old.author,
      old.caption, old.extracted_text, old.image_description);
  END;
  CREATE TRIGGER saves_fts_update AFTER UPDATE ON saves BEGIN
    INSERT INTO saves_fts(saves_fts, rowid, title, note, tags, summary, author, caption,
      extracted_text, image_description)
    VALUES ('delete', old.rowid, old.title, old.note, old.tags, old.summary, old.author,
      old.caption, old.extracted_text, old.image_description);
    INSERT INTO saves_fts(rowid, title, note, tags, summary, author, caption, extracted_text,
      image_description)
    VALUES (new.rowid, new.title, new.note, new.tags, new.summary, new.author, new.caption,
      new.extracted_text, new.image_description);
  END;
  INSERT INTO saves_fts(saves_fts) VALUES ('rebuild');
  `,
  `
  DROP TRIGGER saves_fts_update;
  CREATE TRIGGER saves_fts_update
  AFTER UPDATE OF title, note, tags, summary, author, caption, extracted_text, image_description
  ON saves BEGIN
    INSERT INTO saves_fts(saves_fts, rowid, title, note, tags, summary, author, caption,
      extracted_text, image_description)
    VALUES ('delete', old.rowid, old.title, old.note, old.tags, old.summary, old.author,
      old.caption, old.extracted_text, old.image_description);
    INSERT INTO saves_fts(rowid, title, note, tags, summary, author, caption, extracted_text,
      image_description)
    VALUES (new.rowid, new.title, new.note, new.tags, new.summary, new.author, new.caption,
      new.extracted_text, new.image_description);
  END;
  `,
  `
  CREATE TABLE plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    start_day TEXT NOT NULL,
    end_day TEXT NOT NULL,
    daily_minutes INTEGER,
    reminder_time TEXT NOT NULL DEFAULT '09:00',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE plan_items (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    position INTEGER NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    done_at TEXT,
    rolled_from TEXT,
    UNIQUE (plan_id, save_id)
  );
  CREATE INDEX plan_items_day ON plan_items(day);
  CREATE INDEX plan_items_save ON plan_items(save_id);
  `,
  `ALTER TABLE plans ADD COLUMN reminded_day TEXT;`,
  `
  ALTER TABLE saves ADD COLUMN embedded_hash TEXT;
  `,
  `
  -- title is what every reader shows. A typed title sets title_edited, so extraction leaves it.
  ALTER TABLE saves ADD COLUMN extracted_title TEXT;
  ALTER TABLE saves ADD COLUMN title_edited INTEGER NOT NULL DEFAULT 0;
  UPDATE saves SET extracted_title = title;
  `,
  `
  CREATE TABLE folders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE folder_saves (
    folder_id TEXT NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
    save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
    PRIMARY KEY (folder_id, save_id)
  );
  CREATE INDEX folder_saves_save ON folder_saves(save_id);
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
