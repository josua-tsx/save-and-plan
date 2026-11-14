# Phase 1: Save a Link and See It in a List — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Press Ctrl+Option+S in any app, save the copied link with a note, and see it in the main window's library after a restart.

**Architecture:** An Electron app where the main process owns SQLite, the global shortcut, and both windows. A hidden, pre-created save window is shown on the shortcut so it appears fast. The React renderer (one bundle, two views chosen by URL hash) talks to the main process only through a typed `window.api` exposed by the preload script. Link parsing, platform detection, the saves repository, and shortcut logic are plain modules with unit tests; Electron glue is checked by hand.

**Tech Stack:** Electron, electron-vite, React, TypeScript, better-sqlite3, Vitest, npm.

**Spec:** [`docs/design.md`](../../design.md). Roadmap phase: [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md), "Phase 1: save a link and see it in a list".

## Global Constraints

- macOS 27 or later on Apple Silicon. No other platform is supported or tested.
- All database and file access lives in the Electron main process. Windows reach it only through the typed IPC calls in `src/shared/api.ts`.
- Renderer windows run with `contextIsolation: true` and `nodeIntegration: false`.
- Every record has a UUID `id` (`crypto.randomUUID()`) and `created_at` / `updated_at` as ISO 8601 UTC strings.
- The default global shortcut is `Control+Alt+S` (shown to the user as `⌃⌥S`). Never `Command+Shift+S`.
- The save window appears within 300 ms of the shortcut. Saving returns the user to their work within 1 second.
- A force-quit during a save leaves the database readable, with the save either fully there or absent.
- Saving never waits on the network. Phase 1 makes no network calls at all.
- The database is `library.db` in the app's data folder under `~/Library/Application Support/`: folder `Save and Plan` when packaged, `save-and-plan-dev` when run with `npm run dev`.
- Phase 1 builds no extraction, AI, search, planner, reminders, menu bar icon, or export.

## Decisions this plan adds to the design

- `saves` gets one column the data model does not list: `normalized_url`, with a unique index. `url` keeps the link as you entered it; `normalized_url` is the duplicate key (FR-5).
- Platform detection covers every platform in FR-7 now, since it costs the same as a partial guess. Phase 2's "replacing the Phase 1 guess" item will already be done.
- New saves get `status = 'ready'`, because no processing exists until Phase 2.
- Saving a duplicate with a note fills the existing save's note only when that note is empty.
- Pasting a link into the main window (FR-3) opens the save window with that link filled in, so there is one save path and the note stays available.

## Review Focus

1. **Clipboard text that is not a single link** (a sentence containing a URL, several lines, a file path): the save window opens with an empty link field. Test in Task 2 (`extractUrl`).
2. **A link typed without `https://` or with spaces around it** (`youtube.com/watch?v=abc123`): accepted and stored as an `https://` link. Test in Task 2 (`parseLink`).
3. **Non-web schemes** (`javascript:`, `file:`, `mailto:`): rejected at save, and never handed to the browser. Tests in Task 2 (`parseLink`) and Task 3 (`createLink`).
4. **The same post reached through different link shapes** (`youtu.be` and `youtube.com`, `m.` and `www.`, trailing slash, `#fragment`, reordered parameters): one save. Tests in Task 2 and Task 3.
5. **Enter pressed with an empty or invalid link, or the shortcut pressed again while a note is half typed:** the window stays open with the typed text intact and shows "Enter a valid link". Test in Task 3 (`createLink` returns `invalid_url` and writes nothing); hand check in Task 5.

---

## File structure

```
electron.vite.config.ts        alias @shared -> src/shared for main, preload, renderer
vitest.config.ts               node environment, src/**/*.test.ts, same alias
src/shared/types.ts            Platform, Save, CreateLinkResult, ShortcutState
src/shared/api.ts              Api interface and IPC channel names
src/main/index.ts              app startup: single instance, data folder, wiring
src/main/links/parseLink.ts    link validation and duplicate key
src/main/links/extractUrl.ts   clipboard text -> link or null
src/main/links/platform.ts     host -> Platform
src/main/db/database.ts        open SQLite, pragmas, migrations
src/main/db/saves.ts           saves repository
src/main/db/settings.ts        key-value settings
src/main/shortcut.ts           shortcut manager (register, change, persist)
src/main/windows/saveWindow.ts hidden pre-created save window
src/main/windows/mainWindow.ts main window
src/main/ipc.ts                IPC handlers
src/preload/index.ts           exposes window.api
src/preload/index.d.ts         declares window.api: Api
src/renderer/src/App.tsx       picks SaveView for #/save, LibraryView otherwise
src/renderer/src/SaveView.tsx
src/renderer/src/LibraryView.tsx
src/renderer/src/ShortcutBanner.tsx
src/renderer/src/lib/accelerator.ts  key event -> accelerator, accelerator -> symbols
```

Tests sit beside their module as `*.test.ts`.

---

### Task 1: Project scaffold, test runner, and native module builds

**Files:**
- Create: the electron-vite `react-ts` scaffold at the repository root, `vitest.config.ts`, `src/main/db/smoke.test.ts`, `.gitignore`
- Modify: `package.json`, `electron.vite.config.ts`, `tsconfig.node.json`, `tsconfig.web.json`

**Interfaces:**
- Produces: `npm run dev` (starts the app), `npm test` (runs Vitest), `npm run typecheck`, the `@shared/*` import alias.

- [ ] **Step 1: Commit the docs already staged**

```bash
git commit -m "docs: add design and roadmap"
```

- [ ] **Step 2: Scaffold outside the repo and copy in**

The scaffolder refuses a non-empty folder. Run it in a temporary folder, answer No to the updater plugin and the download mirror prompts, then copy everything except `.git` and `README.md` into the repository root.

```bash
npm create @quick-start/electron@latest save-and-plan -- --template react-ts
```

Set `"name": "save-and-plan"` and `"productName": "Save and Plan"` in `package.json`. Delete the scaffold's demo components, assets, and `Versions` component so `App.tsx` renders only `<h1>Save and Plan</h1>`.

- [ ] **Step 3: Add dependencies**

```bash
npm install better-sqlite3
```

```bash
npm install -D vitest @types/better-sqlite3 @electron/rebuild
```

- [ ] **Step 4: Make the native module work in both Electron and Vitest**

better-sqlite3 is compiled for one runtime at a time. Set these scripts so each command rebuilds for the runtime it uses:

```json
"dev": "electron-rebuild -f -w better-sqlite3 && electron-vite dev",
"build": "npm run typecheck && electron-rebuild -f -w better-sqlite3 && electron-vite build",
"test": "npm rebuild better-sqlite3 && vitest run"
```

Keep the scaffold's `externalizeDepsPlugin()` for main and preload so better-sqlite3 is not bundled.

- [ ] **Step 5: Add the `@shared` alias**

In `electron.vite.config.ts` add `resolve.alias['@shared'] = resolve('src/shared')` to main, preload, and renderer. Add `"paths": { "@shared/*": ["src/shared/*"] }` and `src/shared/**/*` to `include` in both `tsconfig.node.json` and `tsconfig.web.json`. Create `vitest.config.ts` with `environment: 'node'`, `include: ['src/**/*.test.ts']`, and the same alias.

- [ ] **Step 6: Write the smoke test**

`src/main/db/smoke.test.ts`:

```ts
import Database from 'better-sqlite3'
import { expect, test } from 'vitest'

test('better-sqlite3 loads and supports FTS5', () => {
  const db = new Database(':memory:')
  db.exec("CREATE VIRTUAL TABLE t USING fts5(body)")
  expect(db.prepare('SELECT 1 AS n').get()).toEqual({ n: 1 })
})
```

- [ ] **Step 7: Verify**

Run: `npm test` — Expected: 1 passed.
Run: `npm run typecheck` — Expected: no errors.
Run: `npm run dev` — Expected: a window titled "Save and Plan" showing the heading, no errors in the terminal.

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "chore: scaffold Electron app with Vitest and better-sqlite3"
```

---

### Task 2: Link parsing, clipboard extraction, and platform detection

**Files:**
- Create: `src/shared/types.ts`, `src/main/links/parseLink.ts`, `src/main/links/extractUrl.ts`, `src/main/links/platform.ts`
- Test: `src/main/links/parseLink.test.ts`, `src/main/links/extractUrl.test.ts`, `src/main/links/platform.test.ts`

**Interfaces:**
- Produces:
  - `type Platform = 'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'x' | 'reddit' | 'pinterest' | 'other'` in `src/shared/types.ts`
  - `parseLink(input: string): { url: string; normalizedUrl: string } | null`
  - `extractUrl(clipboardText: string): string | null`
  - `detectPlatform(url: string): Platform`

`parseLink` rules, in order:

1. Trim. If the text has no scheme (`/^[a-z][a-z0-9+.-]*:/i` does not match), contains a dot, and contains no whitespace, prepend `https://`. The result is `url`.
2. Parse with `new URL`. Return `null` when parsing fails, the protocol is not `http:` or `https:`, the host has no dot, or a username is present.
3. Build `normalizedUrl`: protocol `https`; host lowercased with a leading `www.` or `m.` removed; default ports removed; `youtu.be/<id>` becomes `youtube.com/watch?v=<id>`; fragment removed; one trailing slash removed from any path other than `/`; query parameters dropped when the name starts with `utm_`, `__cft__`, or `__tn__`, or is one of `fbclid`, `gclid`, `igshid`, `igsh`, `mibextid`, `ref_src`, `rdid`; on `youtube.com` also drop `si`, `feature`, and `t`; remaining parameters sorted by name. Path case is kept.

`extractUrl` returns the trimmed text when it contains no whitespace and `parseLink` accepts it with an explicit `http://` or `https://` scheme; otherwise `null`.

`detectPlatform` matches the host (after removing `www.` / `m.`) when it equals a domain or ends with `.` plus the domain: youtube.com, youtu.be → `youtube`; facebook.com, fb.com, fb.watch → `facebook`; instagram.com → `instagram`; tiktok.com → `tiktok`; x.com, twitter.com, t.co → `x`; reddit.com, redd.it → `reddit`; pin.it, or any host with a `pinterest` label (pinterest.com, pinterest.ph, pinterest.co.uk) → `pinterest`; anything else, including unparseable text → `other`.

- [ ] **Step 1: Write the failing tests**

`parseLink.test.ts`:

```ts
import { describe, expect, test } from 'vitest'
import { parseLink } from './parseLink'

const key = (s: string) => parseLink(s)?.normalizedUrl

describe('parseLink', () => {
  test('removes tracking parameters', () => {
    expect(key('https://www.youtube.com/watch?v=abc123&utm_source=share&si=XYZ'))
      .toBe('https://youtube.com/watch?v=abc123')
    expect(key('https://m.facebook.com/story.php?story_fbid=1&id=2&fbclid=AAA&mibextid=q'))
      .toBe('https://facebook.com/story.php?id=2&story_fbid=1')
  })
  test('treats link shapes of one post as the same', () => {
    expect(key('https://youtu.be/abc123?si=XYZ')).toBe('https://youtube.com/watch?v=abc123')
    expect(key('http://Example.com/Path/?b=2&a=1#section')).toBe('https://example.com/Path?a=1&b=2')
    expect(key('https://example.com/')).toBe('https://example.com/')
    expect(key('https://example.com:443/a')).toBe('https://example.com/a')
  })
  test('keeps the link as entered in url', () => {
    expect(parseLink('https://www.youtube.com/watch?v=abc123&utm_source=share')?.url)
      .toBe('https://www.youtube.com/watch?v=abc123&utm_source=share')
  })
  test('accepts a link without a scheme and with surrounding spaces', () => {
    expect(parseLink('  youtube.com/watch?v=abc123 ')).toEqual({
      url: 'https://youtube.com/watch?v=abc123',
      normalizedUrl: 'https://youtube.com/watch?v=abc123',
    })
  })
  test.each(['', '   ', 'hello world', 'localhost', 'javascript:alert(1)',
    'file:///etc/passwd', 'ftp://example.com/a', 'mailto:a@b.com', 'a@b.com'])(
    'rejects %j', (input) => expect(parseLink(input)).toBeNull())
})
```

`extractUrl.test.ts`:

```ts
import { expect, test } from 'vitest'
import { extractUrl } from './extractUrl'

test('returns a lone http(s) link, trimmed', () => {
  expect(extractUrl(' https://youtu.be/abc123\n')).toBe('https://youtu.be/abc123')
})
test.each(['', 'watch this https://youtu.be/abc123', 'https://a.com\nhttps://b.com',
  '/Users/me/file.png', 'youtube.com/watch?v=abc123', 'javascript:alert(1)'])(
  'returns null for %j', (text) => expect(extractUrl(text)).toBeNull())
```

`platform.test.ts`:

```ts
import { expect, test } from 'vitest'
import { detectPlatform } from './platform'

test.each([
  ['https://www.youtube.com/watch?v=abc123', 'youtube'],
  ['https://youtu.be/abc123', 'youtube'],
  ['https://m.facebook.com/story.php?id=2', 'facebook'],
  ['https://fb.watch/abc/', 'facebook'],
  ['https://www.instagram.com/reel/abc/', 'instagram'],
  ['https://vm.tiktok.com/abc/', 'tiktok'],
  ['https://x.com/user/status/1', 'x'],
  ['https://twitter.com/user/status/1', 'x'],
  ['https://old.reddit.com/r/a/comments/b/', 'reddit'],
  ['https://www.pinterest.ph/pin/1/', 'pinterest'],
  ['https://pin.it/abc', 'pinterest'],
  ['https://notyoutube.com/watch', 'other'],
  ['https://example.com/x.com', 'other'],
  ['not a link', 'other'],
])('%s -> %s', (url, platform) => expect(detectPlatform(url)).toBe(platform))
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test` — Expected: FAIL, the three modules cannot be resolved.

- [ ] **Step 3: Implement `Platform`, `parseLink`, `extractUrl`, and `detectPlatform`** with the signatures and rules above.

- [ ] **Step 4: Run to verify they pass**

Run: `npm test` — Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/shared src/main/links && git commit -m "feat: link parsing, clipboard extraction, platform detection"
```

---

### Task 3: Database and saves repository

**Files:**
- Create: `src/main/db/database.ts`, `src/main/db/saves.ts`
- Modify: `src/shared/types.ts`
- Delete: `src/main/db/smoke.test.ts` (covered by the new tests)
- Test: `src/main/db/database.test.ts`, `src/main/db/saves.test.ts`

**Interfaces:**
- Consumes: `parseLink`, `detectPlatform`, `Platform` from Task 2.
- Produces, in `src/shared/types.ts`:

```ts
export interface Save {
  id: string
  kind: 'link' | 'screenshot'
  url: string | null
  platform: Platform
  note: string
  title: string | null
  author: string | null
  thumbnailPath: string | null
  status: 'processing' | 'ready' | 'partial'
  done: boolean
  createdAt: string
  updatedAt: string
}
export type CreateLinkResult =
  | { ok: true; save: Save; duplicate: boolean }
  | { ok: false; error: 'invalid_url' }
```

- Produces, in main:
  - `openDatabase(filePath: string): Database.Database` — accepts `':memory:'`
  - `createSavesRepo(db: Database.Database, now?: () => Date): SavesRepo` with
    `createLink(input: { url: string; note: string }): CreateLinkResult`, `list(): Save[]`, `get(id: string): Save | null`

`openDatabase` sets `journal_mode = WAL`, `synchronous = FULL`, `foreign_keys = ON`, then runs migrations from an ordered array, tracking the applied count in `PRAGMA user_version`, each migration in one transaction. Migration 1 creates:

```sql
CREATE TABLE saves (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link','screenshot')),
  url TEXT,
  normalized_url TEXT,
  platform TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  title TEXT, author TEXT, caption TEXT, transcript TEXT,
  duration_seconds INTEGER,
  extracted_text TEXT, image_description TEXT, summary TEXT,
  tags TEXT, embedding BLOB,
  thumbnail_path TEXT, screenshot_path TEXT,
  status TEXT NOT NULL CHECK (status IN ('processing','ready','partial')),
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX saves_normalized_url ON saves(normalized_url) WHERE normalized_url IS NOT NULL;
CREATE INDEX saves_created_at ON saves(created_at DESC);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

`createLink` behavior: `parseLink` returns `null` → `{ ok: false, error: 'invalid_url' }`, nothing written. A row with the same `normalized_url` exists → return it with `duplicate: true`; if its note is empty and the new trimmed note is not, store the new note and bump `updated_at` first. Otherwise insert one row in a single statement with `kind 'link'`, `status 'ready'`, the trimmed note, and `platform` from `detectPlatform`. `list` orders by `created_at DESC, rowid DESC`.

- [ ] **Step 1: Write the failing tests**

`database.test.ts`:

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDatabase } from './database'

test('creates the schema once and reopens cleanly', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'sap-')), 'library.db')
  const first = openDatabase(file)
  expect(first.pragma('journal_mode', { simple: true })).toBe('wal')
  expect(first.pragma('user_version', { simple: true })).toBe(1)
  first.close()
  const second = openDatabase(file)
  expect(second.prepare('SELECT count(*) AS n FROM saves').get()).toEqual({ n: 0 })
  expect(second.prepare('SELECT count(*) AS n FROM settings').get()).toEqual({ n: 0 })
})
```

`saves.test.ts`:

```ts
import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createSavesRepo, type SavesRepo } from './saves'

let repo: SavesRepo
let clock: number
beforeEach(() => {
  clock = Date.parse('2026-11-14T09:00:00.000Z')
  repo = createSavesRepo(openDatabase(':memory:'), () => new Date(clock++))
})

test('creates a link save', () => {
  const r = repo.createLink({ url: 'https://youtu.be/abc123?si=XYZ', note: '  AI captions tool ' })
  if (!r.ok) throw new Error('expected ok')
  expect(r.duplicate).toBe(false)
  expect(r.save).toMatchObject({
    kind: 'link', url: 'https://youtu.be/abc123?si=XYZ', platform: 'youtube',
    note: 'AI captions tool', status: 'ready', done: false,
    createdAt: '2026-11-14T09:00:00.000Z', updatedAt: '2026-11-14T09:00:00.000Z',
  })
  expect(r.save.id).toMatch(/^[0-9a-f-]{36}$/)
  expect(repo.get(r.save.id)).toEqual(r.save)
})

test('lists newest first', () => {
  repo.createLink({ url: 'https://example.com/a', note: '' })
  repo.createLink({ url: 'https://example.com/b', note: '' })
  expect(repo.list().map((s) => s.url)).toEqual(['https://example.com/b', 'https://example.com/a'])
})

test('returns the existing save for the same post in another link shape', () => {
  const first = repo.createLink({ url: 'https://www.youtube.com/watch?v=abc123', note: 'pasta' })
  const again = repo.createLink({ url: 'https://youtu.be/abc123?utm_source=share', note: 'other' })
  if (!first.ok || !again.ok) throw new Error('expected ok')
  expect(again.duplicate).toBe(true)
  expect(again.save.id).toBe(first.save.id)
  expect(again.save.note).toBe('pasta')
  expect(repo.list()).toHaveLength(1)
})

test('a duplicate fills an empty note', () => {
  repo.createLink({ url: 'https://example.com/a', note: '' })
  const again = repo.createLink({ url: 'https://example.com/a/', note: 'try this' })
  if (!again.ok) throw new Error('expected ok')
  expect(again.save.note).toBe('try this')
})

test.each(['', 'not a link', 'javascript:alert(1)', 'file:///etc/passwd'])(
  'rejects %j and writes nothing', (url) => {
    expect(repo.createLink({ url, note: 'x' })).toEqual({ ok: false, error: 'invalid_url' })
    expect(repo.list()).toEqual([])
  })

test('stores a long note with emoji and line breaks unchanged', () => {
  const note = 'line one\nline two 🍝 ' + 'x'.repeat(5000)
  const r = repo.createLink({ url: 'https://example.com/n', note })
  if (!r.ok) throw new Error('expected ok')
  expect(repo.get(r.save.id)?.note).toBe(note)
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test` — Expected: FAIL, `./database` and `./saves` cannot be resolved.

- [ ] **Step 3: Implement `openDatabase` and `createSavesRepo`** as specified. Map snake_case columns to the camelCase `Save` in one row-mapping function, and `done` from 0/1 to boolean.

- [ ] **Step 4: Run to verify they pass**

Run: `npm test` — Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: SQLite schema and saves repository with duplicate detection"
```

---

### Task 4: Settings store and shortcut manager

**Files:**
- Create: `src/main/db/settings.ts`, `src/main/shortcut.ts`, `src/renderer/src/lib/accelerator.ts`
- Modify: `src/shared/types.ts`
- Test: `src/main/db/settings.test.ts`, `src/main/shortcut.test.ts`, `src/renderer/src/lib/accelerator.test.ts`

**Interfaces:**
- Consumes: `openDatabase` from Task 3.
- Produces:
  - `export interface ShortcutState { accelerator: string; registered: boolean }` in `src/shared/types.ts`
  - `createSettingsStore(db): { get(key: string): string | null; set(key: string, value: string): void }`
  - `export const DEFAULT_SHORTCUT = 'Control+Alt+S'`
  - `createShortcutManager(deps: { register(accelerator: string, onPress: () => void): boolean; unregister(accelerator: string): void }, settings: SettingsStore, onPress: () => void): { start(): ShortcutState; get(): ShortcutState; change(accelerator: string): ShortcutState }`
  - `acceleratorFromKeyEvent(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): string | null`
  - `formatAccelerator(accelerator: string): string`

Shortcut manager behavior: the accelerator is read from settings key `shortcut`, falling back to `DEFAULT_SHORTCUT`. `start` registers it and returns the state. A `register` that returns `false` or throws counts as not registered. `change` unregisters the current accelerator if it was registered, then registers the new one. On success it saves the new accelerator to settings. On failure it registers the previous accelerator again if that one had been registered, saves nothing, and returns `{ accelerator: <the requested one>, registered: false }`; `get()` afterwards still returns the previous working state.

`acceleratorFromKeyEvent` reads `code`, not `key`, because Option changes the typed character. It supports `KeyA`–`KeyZ`, `Digit0`–`Digit9`, and `F1`–`F12`, requires at least one modifier, and joins parts in the order `Control`, `Alt`, `Shift`, `Command`. `formatAccelerator` maps `Control` → `⌃`, `Alt` → `⌥`, `Shift` → `⇧`, `Command` → `⌘`, and joins without separators.

- [ ] **Step 1: Write the failing tests**

`settings.test.ts`:

```ts
import { expect, test } from 'vitest'
import { openDatabase } from './database'
import { createSettingsStore } from './settings'

test('gets, sets, and overwrites', () => {
  const s = createSettingsStore(openDatabase(':memory:'))
  expect(s.get('shortcut')).toBeNull()
  s.set('shortcut', 'Control+Alt+S')
  s.set('shortcut', 'Control+Alt+D')
  expect(s.get('shortcut')).toBe('Control+Alt+D')
})
```

`shortcut.test.ts`:

```ts
import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from './db/database'
import { createSettingsStore } from './db/settings'
import { createShortcutManager, DEFAULT_SHORTCUT } from './shortcut'

let taken: Set<string>
let active: Map<string, () => void>
let settings: ReturnType<typeof createSettingsStore>
const deps = {
  register: (a: string, cb: () => void) => {
    if (a === 'Bad+Key') throw new Error('invalid accelerator')
    if (taken.has(a)) return false
    active.set(a, cb)
    return true
  },
  unregister: (a: string) => void active.delete(a),
}
beforeEach(() => {
  taken = new Set()
  active = new Map()
  settings = createSettingsStore(openDatabase(':memory:'))
})

test('registers the default and fires onPress', () => {
  let presses = 0
  const m = createShortcutManager(deps, settings, () => presses++)
  expect(m.start()).toEqual({ accelerator: 'Control+Alt+S', registered: true })
  active.get(DEFAULT_SHORTCUT)!()
  expect(presses).toBe(1)
})

test('reports a taken shortcut', () => {
  taken.add('Control+Alt+S')
  const m = createShortcutManager(deps, settings, () => {})
  expect(m.start()).toEqual({ accelerator: 'Control+Alt+S', registered: false })
})

test('change registers, persists, and releases the old one', () => {
  const m = createShortcutManager(deps, settings, () => {})
  m.start()
  expect(m.change('Control+Alt+D')).toEqual({ accelerator: 'Control+Alt+D', registered: true })
  expect([...active.keys()]).toEqual(['Control+Alt+D'])
  expect(settings.get('shortcut')).toBe('Control+Alt+D')
  expect(createShortcutManager(deps, settings, () => {}).get().accelerator).toBe('Control+Alt+D')
})

test.each(['Control+Alt+X', 'Bad+Key'])('a failed change to %s keeps the old shortcut', (next) => {
  taken.add('Control+Alt+X')
  const m = createShortcutManager(deps, settings, () => {})
  m.start()
  expect(m.change(next)).toEqual({ accelerator: next, registered: false })
  expect(m.get()).toEqual({ accelerator: 'Control+Alt+S', registered: true })
  expect([...active.keys()]).toEqual(['Control+Alt+S'])
  expect(settings.get('shortcut')).toBeNull()
})
```

`accelerator.test.ts`:

```ts
import { expect, test } from 'vitest'
import { acceleratorFromKeyEvent, formatAccelerator } from './accelerator'

const ev = (code: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>>) =>
  ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods })

test('builds accelerators from key events', () => {
  expect(acceleratorFromKeyEvent(ev('KeyS', { ctrlKey: true, altKey: true }))).toBe('Control+Alt+S')
  expect(acceleratorFromKeyEvent(ev('Digit1', { metaKey: true, shiftKey: true }))).toBe('Shift+Command+1')
  expect(acceleratorFromKeyEvent(ev('F5', { altKey: true }))).toBe('Alt+F5')
})
test('needs a modifier and a supported key', () => {
  expect(acceleratorFromKeyEvent(ev('KeyS', {}))).toBeNull()
  expect(acceleratorFromKeyEvent(ev('AltLeft', { altKey: true }))).toBeNull()
  expect(acceleratorFromKeyEvent(ev('Space', { ctrlKey: true }))).toBeNull()
})
test('formats for display', () => {
  expect(formatAccelerator('Control+Alt+S')).toBe('⌃⌥S')
  expect(formatAccelerator('Shift+Command+1')).toBe('⇧⌘1')
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test` — Expected: FAIL, the three modules cannot be resolved.

- [ ] **Step 3: Implement the settings store, shortcut manager, and accelerator helpers** as specified.

- [ ] **Step 4: Run to verify they pass**

Run: `npm test` — Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: settings store and shortcut manager"
```

---

### Task 5: Shortcut to save window to database

**Files:**
- Create: `src/shared/api.ts`, `src/main/windows/saveWindow.ts`, `src/main/windows/mainWindow.ts`, `src/main/ipc.ts`, `src/renderer/src/SaveView.tsx`
- Modify: `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`, `src/renderer/src/App.tsx`

**Interfaces:**
- Consumes: `extractUrl`, `createSavesRepo`, `openDatabase`, `createSettingsStore`, `createShortcutManager`, and the shared types.
- Produces, in `src/shared/api.ts` (the preload implements it, `index.d.ts` declares `window.api: Api`):

```ts
export interface Api {
  saves: {
    list(): Promise<Save[]>
    createLink(input: { url: string; note: string }): Promise<CreateLinkResult>
    openOriginal(id: string): Promise<void>
    onChanged(cb: (e: { highlightId: string | null }) => void): () => void
  }
  saveWindow: {
    onOpen(cb: (p: { url: string | null }) => void): () => void
    openWith(text: string): Promise<boolean>
    close(): void
    shown(): void
  }
  shortcut: {
    get(): Promise<ShortcutState>
    set(accelerator: string): Promise<ShortcutState>
  }
}
export const CHANNELS = {
  savesList: 'saves:list', savesCreateLink: 'saves:createLink',
  savesOpenOriginal: 'saves:openOriginal', savesChanged: 'saves:changed',
  saveWindowOpen: 'saveWindow:open', saveWindowOpenWith: 'saveWindow:openWith',
  saveWindowClose: 'saveWindow:close', saveWindowShown: 'saveWindow:shown',
  shortcutGet: 'shortcut:get', shortcutSet: 'shortcut:set',
} as const
```

  Every `on*` method returns a function that removes the listener.
- Produces, in main: `createSaveWindow(): { open(url: string | null): void; hide(): void; isVisible(): boolean }` and `createMainWindow(): { show(): void; send(channel: string, payload: unknown): void; isVisible(): boolean }`.

Main process behavior:

- **Startup (`index.ts`):** call `app.requestSingleInstanceLock()` and quit when it returns `false`; a second launch shows the first instance's main window. Before `ready`, set `userData` to `<appData>/Save and Plan` when `app.isPackaged`, otherwise `<appData>/save-and-plan-dev`. On `ready`: open `library.db` in `userData`, build the repo, settings, and windows, register IPC handlers, then start the shortcut manager with Electron's `globalShortcut`. Closing the main window keeps the app running; `activate` shows it again. Unregister shortcuts on `will-quit`.
- **Simulating a taken shortcut:** when not packaged and `SAP_SIMULATE_SHORTCUT_TAKEN` is set, `register` returns `false` for that accelerator. Task 6 uses this for its hand check.
- **Save window:** created once at startup, never destroyed: `show: false`, `frame: false`, `alwaysOnTop: true`, `type: 'panel'`, `resizable: false`, 560 × 150, loads the renderer at `#/save`. `open(url)`: when already visible, only focus it, sending nothing, so typed text survives. Otherwise send `saveWindow:open` with `{ url }`, center it on the display under the cursor, and show it. `hide()` hides it. Hide on blur.
- **Shortcut press:** read `clipboard.readText()`, pass it through `extractUrl`, call `saveWindow.open(result)`.
- **`saves:createLink`:** call the repo. On `invalid_url`, return the result and leave the window open. On success: hide the save window, send `saves:changed` to the main window with `highlightId` set to the save's id when `duplicate` is true and `null` otherwise, and when `duplicate` is true also show and focus the main window. Return the result.
- **`saveWindow:openWith(text)`:** `extractUrl(text)`; when it is a link, open the save window with it and return `true`; otherwise return `false`.
- **`saves:openOriginal(id)`:** look the save up by id and call `shell.openExternal(save.url)` only when `parseLink(save.url)` is not null. The renderer never passes a URL.
- **Timing:** when `SAP_TIMING=1`, record `performance.now()` at the shortcut press and log `save window shown in <n> ms` when `saveWindow:shown` arrives.

`SaveView` behavior: two fields, "Link" and "Note (optional)". On `onOpen`: set the link field to `url ?? ''`, clear the note and any error, focus the note field when a link was filled in and the link field otherwise, then call `api.saveWindow.shown()` after two animation frames. Enter in either field calls `createLink`; on `invalid_url` show "Enter a valid link" under the link field and keep both fields as typed. Escape calls `api.saveWindow.close()`. `App.tsx` renders `SaveView` when `location.hash` is `#/save`.

- [ ] **Step 1: Write `src/shared/api.ts`** exactly as above.

- [ ] **Step 2: Implement the preload** so `window.api` satisfies `Api` using `ipcRenderer.invoke` for promise methods and `ipcRenderer.send` / `on` for the rest, exposed with `contextBridge.exposeInMainWorld('api', api)`.

- [ ] **Step 3: Implement `saveWindow.ts`, `mainWindow.ts`, `ipc.ts`, and the startup wiring in `index.ts`.**

- [ ] **Step 4: Implement `SaveView.tsx` and the hash switch in `App.tsx`.**

- [ ] **Step 5: Verify types and tests**

Run: `npm run typecheck && npm test` — Expected: no errors, all tests pass.

- [ ] **Step 6: Verify by hand**

Run: `SAP_TIMING=1 npm run dev`

1. Copy `https://youtu.be/dQw4w9WgXcQ?si=abc`, click into another app, press ⌃⌥S. Expected: the save window appears with the link filled in and the cursor in the note field; the terminal logs `save window shown in <n> ms` with n under 300.
2. Type `test note`, press Enter. Expected: the window closes and the other app still has keyboard focus. If it does not, call `app.hide()` after hiding the save window whenever the main window is not visible, and repeat this check.
3. Copy the words `hello there`, press ⌃⌥S. Expected: empty link field, focused. Press Enter. Expected: "Enter a valid link", window stays open.
4. Type half a note, press ⌃⌥S again. Expected: the note is still there. Press Escape. Expected: the window closes.
5. Run `sqlite3 ~/Library/Application\ Support/save-and-plan-dev/library.db "SELECT url, platform, note FROM saves"`. Expected: one row, `https://youtu.be/dQw4w9WgXcQ?si=abc|youtube|test note`.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat: global shortcut and save window"
```

---

### Task 6: Main window library

**Files:**
- Create: `src/renderer/src/LibraryView.tsx`, `src/renderer/src/ShortcutBanner.tsx`, `src/renderer/src/library.css`
- Modify: `src/renderer/src/App.tsx`

**Interfaces:**
- Consumes: `window.api` (`Api` from Task 5), `Save`, `ShortcutState`, `acceleratorFromKeyEvent`, `formatAccelerator`.
- Produces: nothing later tasks in this phase use. Phase 5 fills the plan strip slot.

`LibraryView` behavior:

- **Layout, top to bottom:** an empty `<section data-slot="plan-strip">` that takes no height (Phase 5 fills it), the `ShortcutBanner` when needed, then the list.
- **List:** load with `api.saves.list()` on mount and again on every `onChanged`. Each row shows the platform label (`YouTube`, `Facebook`, `Instagram`, `TikTok`, `X`, `Reddit`, `Pinterest`, `Link` for `other`), the note (omitted when empty), the link in one truncated line, and the save date as `Nov 14, 2026`. Rows are buttons: click or Enter calls `api.saves.openOriginal(save.id)`.
- **Empty state:** "No saves yet. Copy a link and press ⌃⌥S." using `formatAccelerator` on the current shortcut.
- **Duplicate highlight:** when `onChanged` carries a `highlightId`, scroll that row into view and show an "Already saved" label on it for 3 seconds.
- **Paste (FR-3):** a `paste` listener on the window, ignored when the event target is an input or textarea, passes the clipboard text to `api.saveWindow.openWith(text)`. When it returns `false`, show "That isn't a link" for 3 seconds at the top of the list.

`ShortcutBanner` behavior: load `api.shortcut.get()` on mount. When `registered` is `false`, show "The shortcut ⌃⌥S is used by another app. Press a new one:" with a focusable capture field. Each keydown in the field runs `acceleratorFromKeyEvent`; a non-null result is shown formatted and sent to `api.shortcut.set()`. When the returned state has `registered: true`, replace the banner with "Shortcut set to ⌃⌥D" for 3 seconds. Otherwise show "That one is taken too. Try another." The banner is not shown when the shortcut registered.

- [ ] **Step 1: Implement `LibraryView.tsx`, `ShortcutBanner.tsx`, and their styles;** render `LibraryView` from `App.tsx` when the hash is not `#/save`.

- [ ] **Step 2: Verify types and tests**

Run: `npm run typecheck && npm test` — Expected: no errors, all tests pass.

- [ ] **Step 3: Verify by hand**

Run: `npm run dev`

1. Expected: the save from Task 5 is listed with `YouTube`, `test note`, the link, and today's date.
2. Save a second link with the shortcut. Expected: it appears at the top without reloading.
3. Click a row. Expected: the post opens in the default browser.
4. Copy `https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=x`, press ⌃⌥S, Enter. Expected: the main window comes forward, the first save shows "Already saved", and the list length is unchanged.
5. Click the main window's list area, copy a new link, press ⌘V. Expected: the save window opens with the link. Copy plain words and press ⌘V. Expected: "That isn't a link".
6. Quit, then run `SAP_SIMULATE_SHORTCUT_TAKEN=Control+Alt+S npm run dev`. Expected: the banner shows. Press ⌃⌥D in its field. Expected: "Shortcut set to ⌃⌥D", and ⌃⌥D opens the save window. Quit, run `npm run dev`, and set it back with `sqlite3 ~/Library/Application\ Support/save-and-plan-dev/library.db "DELETE FROM settings WHERE key='shortcut'"`.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: main window library with paste, duplicates, and shortcut banner"
```

---

### Task 7: Phase acceptance

**Files:**
- Modify: `planning/save-and-plan-roadmap.md` (tick Phase 1 work items)

- [ ] **Step 1: Run the automated checks**

Run: `npm run typecheck && npm test` — Expected: no errors, all tests pass.

- [ ] **Step 2: Run the roadmap's six acceptance checks with the owner**

Run: `SAP_TIMING=1 npm run dev`

1. With another app focused, the shortcut shows the save window with the copied link, and the log reads under 300 ms on five presses in a row.
2. Typing a note and pressing Enter closes the window, and the save is at the top of the list.
3. Quitting (⌘Q) and running `npm run dev` again keeps the save.
4. Saving the same link again, once as is and once with `?utm_source=test` added, shows the existing save both times.
5. Clicking a save opens the original post in the browser.
6. Press Enter on a new save and immediately run `pkill -9 -f "save-and-plan/node_modules/electron"`. Then run `sqlite3 ~/Library/Application\ Support/save-and-plan-dev/library.db "PRAGMA integrity_check; SELECT count(*) FROM saves"`. Expected: `ok` and a count, and the app reopens with a readable library. Repeat three times.

- [ ] **Step 3: Tick the Phase 1 work items in the roadmap** for everything that passed. Leave a failed check as unticked work under the phase with a one-line note.

- [ ] **Step 4: Commit**

```bash
git add planning/save-and-plan-roadmap.md && git commit -m "docs: tick Phase 1 in roadmap"
```
