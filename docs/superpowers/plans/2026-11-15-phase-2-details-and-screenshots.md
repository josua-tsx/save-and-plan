# Phase 2: Pull In Details and Save Screenshots — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saves fill in their own title, author, thumbnail, and caption in the background, YouTube saves get their length, and screenshots can be saved alone or with a link.

**Architecture:** Every save goes through a background queue backed by a `jobs` table, so work survives restarts. Phase 2 has one step, `extract`, which picks an extractor by platform, fetches preview data, downloads the image into the app's data folder, and writes the fields back. The renderer reads images through a custom `sap-media:` protocol scoped to that folder. Extractors take an injected `fetch`, so they are tested with fixed HTML and JSON.

**Tech Stack:** Electron, electron-vite, React, TypeScript, better-sqlite3, Vitest. No new dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-4, FR-6 to FR-11, section 9) and [`docs/design-system.md`](../../design-system.md) for every screen. Roadmap: [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md), "Phase 2", including the gate A result table.

## Global Constraints

- Everything in the Phase 1 plan's Global Constraints still holds, except "Phase 1 makes no network calls at all."
- Saving never waits on the network (FR-6). A save is written and the window closes before any fetch starts.
- A failed fetch never loses a save. It is retried in the background and can be retried by hand (FR-11).
- A typical link is fully processed within 30 seconds.
- Network calls go only to the saved link's own site, the image URL that site names, `www.youtube.com`, and `i.ytimg.com`. The one exception: a web page whose plain fetch finds no picture is loaded in a hidden browser window, which also contacts the servers that page loads from.
- Every page fetch uses `User-Agent: Twitterbot/1.0`, except the YouTube watch page, which uses the browser string in Task 4. Gate A showed Facebook and TikTok only send preview tags to a crawler like this.
- Files live under the app's data folder: `thumbnails/<saveId>.<ext>` and `screenshots/<uuid>.<ext>`. The database stores these relative paths.
- Accepted images are PNG, JPEG, GIF, and WebP, identified by their first bytes, never by the declared type. SVG is never accepted.
- Copy follows `docs/design-system.md` section 9: sentence case, "Processing…", "Couldn't read this post. Your link and note are saved.", nothing red, no "error" wording.
- Motion follows `docs/design-system.md` section 8. The processing sweep (1.4 s loop) runs only while a card is processing, and stops under Reduce Motion.

## Decisions this plan adds to the design

- `jobs` gets `created_at` and `updated_at` beyond the data model's list, for the portability requirement. Its `status` is one of `pending`, `running`, `done`, `empty`, `failed`. `empty` means the step finished and found nothing useful.
- A save's status comes from its jobs: any `pending` or `running` gives `processing`, otherwise any `empty` or `failed` gives `partial`, otherwise `ready`. A save with no jobs is `ready`.
- A step that throws is retried after 30 seconds, then 2 minutes, then 10 minutes. The 4th failure marks the job `failed`. A step that finishes without useful data returns `empty` and is not retried.
- An HTTP 404, 410, or other 4xx (except 429), a login redirect, or a page with no preview tags is "nothing useful", not a failure. A network error, a timeout, a 429, or a 5xx is a failure.
- Saves made before Phase 2 are marked `processing` by the migration. At startup the queue gives every `processing` save that has no `pending` or `running` job a fresh `extract` job. The same rule repairs a crash between writing a save and queueing its job.
- Screenshot saves also go through the queue. `extract` returns `done` at once for a save with no link, and returns `done` when a save has a screenshot even if its link gave nothing. Phase 3 appends its steps after `extract`.
- A screenshot saved with a link that is already saved attaches the screenshot to the existing save, if that save has none, and processes it again. Otherwise the new file is deleted and the existing save is shown, as FR-5 does for links.
- Transcripts are not fetched (gate A). Unknown length stays `null`.

## Review Focus

1. **Offline at save time:** the save appears at once as processing, becomes partial with Retry after the last attempt, and is never lost. Test in Task 2 (`a step that keeps throwing ends failed and the save partial`).
2. **The app quits while a job runs:** on the next start the job runs again. Test in Task 2 (`start resets running jobs`).
3. **Hostile or huge responses:** a 50 MB page, a 30 MB image, or an SVG named `.png` must not hang the queue or reach disk. Tests in Task 3 (`stops reading at the cap`) and Task 5 (`rejects svg and oversize images`).
4. **Login walls and placeholder titles:** Instagram's login redirect and Facebook's bare "Facebook" title must not become a save's title. Tests in Task 3.
5. **Image URLs from untrusted pages:** relative, protocol-relative, `data:`, and `javascript:` image URLs, and `sap-media://` paths containing `..`. Tests in Task 3 (`resolves and filters image urls`) and Task 5 (`resolveMediaPath refuses to leave the folder`).

---

## File structure

```
src/shared/types.ts             Save gains caption, durationSeconds, screenshotPath; CreateSaveResult
src/shared/api.ts               saves.retry, saves.createScreenshot, saveWindow.openWithImage
src/main/db/database.ts         migration 2: jobs table, pre-Phase-2 saves to processing
src/main/db/saves.ts            applyExtraction, setStatus, createScreenshot
src/main/jobs/status.ts         saveStatus(jobStatuses)
src/main/jobs/queue.ts          job queue over the jobs table
src/main/extract/types.ts       Extraction, Extractor, Fetcher
src/main/extract/meta.ts        parseMeta, decodeEntities, readTextCapped
src/main/extract/generic.ts     preview-tag extractor for every non-YouTube link
src/main/extract/youtube.ts     oEmbed plus watch-page length
src/main/extract/step.ts        the extract job step
src/main/extract/testing.ts     fakeResponse helper for tests
src/main/media/files.ts         sniffImageType, downloadImage, writeScreenshot, resolveMediaPath
src/main/media/protocol.ts      sap-media: scheme registration and handler
src/main/index.ts, ipc.ts       wiring
src/renderer/index.html         CSP img-src adds blob: and sap-media:
src/renderer/src/SaveCard.tsx   photo, duration badge, processing, partial with Retry
src/renderer/src/SaveView.tsx   attached screenshot
src/renderer/src/MainView.tsx   drop a screenshot on the window
src/renderer/src/lib/format.ts  formatDuration, mediaUrl, photoOf
```

Tests sit beside their module as `*.test.ts`.

---

### Task 1: Schema, types, and the saves repository

**Files:**
- Modify: `src/main/db/database.ts`, `src/main/db/saves.ts`, `src/shared/types.ts`
- Test: `src/main/db/database.test.ts`, `src/main/db/saves.test.ts`

**Interfaces:**
- Produces:
  - `Save` gains `caption: string | null`, `durationSeconds: number | null`, `screenshotPath: string | null`.
  - `type CreateSaveResult = { ok: true; save: Save; duplicate: boolean } | { ok: false; error: 'invalid_url' | 'invalid_image' | 'failed' }`, replacing `CreateLinkResult` everywhere.
  - `SavesRepo.applyExtraction(id: string, fields: SaveFields): void`, where `SaveFields = { title?: string; author?: string; caption?: string; durationSeconds?: number; thumbnailPath?: string }`. Each given field overwrites; omitted fields keep their value. Bumps `updated_at`. Never touches `note`.
  - `SavesRepo.setStatus(id: string, status: Save['status']): void`
  - `SavesRepo.createScreenshot(input: { url: string; note: string; screenshotPath: string }): CreateSaveResult & { attached?: boolean }`. It inserts `kind = 'screenshot'` with `status = 'processing'`. An empty `url` makes a screenshot-only save with `url`, `normalized_url` null and `platform = 'other'`. A valid new `url` is stored with its `normalized_url` and `detectPlatform` result. An invalid non-empty `url` returns `invalid_url`. A `url` that matches an existing save returns that save with `duplicate: true`, and `attached: true` when its empty `screenshot_path` was filled.

Migration 2, appended to `MIGRATIONS`:

```sql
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
UPDATE saves SET status = 'processing' WHERE kind = 'link' AND status = 'ready';
```

`createLink` now inserts with `status = 'processing'`.

- [ ] **Step 1: Write the failing tests**

In `database.test.ts`: `migration 2 marks existing link saves processing` (open a file database at version 1 with one `ready` link save, reopen, expect `status = 'processing'` and `user_version = 2`).

In `saves.test.ts`, update `creates a link save` to expect `status: 'processing'`, `caption: null`, `durationSeconds: null`, `screenshotPath: null`, then add:

```ts
test('applyExtraction overwrites given fields and keeps the rest', () => {
  const r = repo.createLink({ url: 'https://example.com/a', note: 'mine' })
  if (!r.ok) throw new Error('expected ok')
  repo.applyExtraction(r.save.id, { title: 'A', caption: 'first' })
  repo.applyExtraction(r.save.id, { caption: 'second', durationSeconds: 213 })
  expect(repo.get(r.save.id)).toMatchObject({
    title: 'A', caption: 'second', durationSeconds: 213, note: 'mine'
  })
})

test('createScreenshot without a link makes a screenshot save', () => {
  const r = repo.createScreenshot({ url: '', note: 'menu', screenshotPath: 'screenshots/x.png' })
  if (!r.ok) throw new Error('expected ok')
  expect(r.save).toMatchObject({ kind: 'screenshot', url: null, platform: 'other',
    screenshotPath: 'screenshots/x.png', status: 'processing' })
})

test('createScreenshot attaches to an existing save that has none', () => {
  const first = repo.createLink({ url: 'https://www.instagram.com/reels/Dftx2QjvrQA/', note: '' })
  const shot = repo.createScreenshot({
    url: 'https://instagram.com/reels/Dftx2QjvrQA', note: 'adobo', screenshotPath: 'screenshots/y.png'
  })
  if (!first.ok || !shot.ok) throw new Error('expected ok')
  expect(shot).toMatchObject({ duplicate: true, attached: true })
  expect(repo.get(first.save.id)).toMatchObject({ screenshotPath: 'screenshots/y.png', note: 'adobo' })
  expect(repo.list()).toHaveLength(1)
})
```

Also: `createScreenshot does not replace an existing screenshot` (expects `attached: false` and the first path kept) and `createScreenshot rejects an invalid link` (expects `{ ok: false, error: 'invalid_url' }` and nothing written).

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/main/db` — Expected: FAIL on the new tests.

- [ ] **Step 3: Implement the migration, the type changes, and the three repo methods.** Rename `CreateLinkResult` to `CreateSaveResult` in `types.ts`, `api.ts`, `ipc.ts`, and `SaveView.tsx`. A duplicate screenshot fills an empty note the same way `createLink` does.

- [ ] **Step 4: Run all tests and typecheck**

Run: `npm run typecheck && npm test` — Expected: no errors, all pass.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: jobs table, extraction fields, and screenshot saves in the repository"
```

---

### Task 2: Job queue

**Files:**
- Create: `src/main/jobs/status.ts`, `src/main/jobs/queue.ts`
- Test: `src/main/jobs/status.test.ts`, `src/main/jobs/queue.test.ts`

**Interfaces:**
- Consumes: `SavesRepo.get`, `SavesRepo.setStatus` (Task 1).
- Produces:
  - `type JobStatus = 'pending' | 'running' | 'done' | 'empty' | 'failed'`
  - `saveStatus(statuses: JobStatus[]): Save['status']`, following the rule in "Decisions".
  - `type StepName = 'extract'` and `const STEP_ORDER: StepName[] = ['extract']`. Phase 3 appends to both.
  - `type Step = (save: Save) => Promise<'done' | 'empty'>`. Throwing means "retry later".
  - `createJobQueue(deps: { db: Database.Database; saves: SavesRepo; steps: Record<StepName, Step>; now?: () => Date; onSaveChanged(id: string): void }): JobQueue`
  - `JobQueue.enqueue(saveId: string): void` deletes the save's jobs, inserts a `pending` job for `STEP_ORDER[0]` due now, sets the save `processing`, and wakes the loop.
  - `JobQueue.start(): void` sets `running` jobs back to `pending`, enqueues every `processing` save with no `pending` or `running` job, and starts the loop.
  - `JobQueue.runDue(): Promise<boolean>` runs the oldest due `pending` job, if one exists, and returns whether it ran one. Tests drive the queue only through this.
  - `JobQueue.stop(): void`

After each job: on `done` or `empty`, insert the next step from `STEP_ORDER` if there is one. On a throw, increment `attempts`, store the message in `last_error`, and either set `run_after` to now plus 30 s, 2 min, or 10 min, or mark the job `failed` on the 4th failure. Then set the save's status with `saveStatus` over all its jobs and call `onSaveChanged(saveId)`. The loop runs one job at a time. Between jobs it waits for `enqueue` or for the next `run_after`, whichever comes first, and wakes at least once a minute. A job whose save no longer exists is deleted.

- [ ] **Step 1: Write the failing tests**

`status.test.ts`: `[]` → `ready`; `['done']` → `ready`; `['done','pending']` → `processing`; `['running']` → `processing`; `['empty']` → `partial`; `['done','failed']` → `partial`.

`queue.test.ts`, with an in-memory database, a real `SavesRepo`, a settable clock, and a fake `extract` step:

- `runs a due job and marks the save ready`: step resolves `'done'`. After `runDue()` the save is `ready`, `onSaveChanged` got its id, and a second `runDue()` returns `false`.
- `an empty result makes the save partial without retrying`: step resolves `'empty'`. Status `partial`, and the step was called once after advancing the clock 1 hour.
- `retries a throwing step after 30 s, 2 min, and 10 min`: step throws. `runDue()` runs it. It returns `false` again until the clock moves 30 s, then 2 min, then 10 min. The save stays `processing` throughout.
- `a step that keeps throwing ends failed and the save partial`: after the 4th throw the job is `failed`, `last_error` holds the message, and the save is `partial`.
- `start resets running jobs`: insert a `running` job by hand, call `start()` then `stop()`, and expect the job `pending`. The next `runDue()` runs it.
- `start queues processing saves that have no job`: a `processing` save with no jobs gets one `pending` `extract` job.
- `enqueue replaces earlier jobs`: after a `failed` job, `enqueue` leaves exactly one `pending` job, and the save is `processing`.

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/main/jobs` — Expected: FAIL, modules missing.

- [ ] **Step 3: Implement `status.ts` and `queue.ts`.** Set the `running` status and read the job in one transaction, so a job never runs twice. Use `setTimeout` and `clearTimeout` for the loop, and make `stop()` cancel any pending timer.

- [ ] **Step 4: Run the tests**

Run: `npm test -- src/main/jobs` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: background job queue with retries that survive restarts"
```

---

### Task 3: Preview tags and the generic extractor

**Files:**
- Create: `src/main/extract/types.ts`, `src/main/extract/meta.ts`, `src/main/extract/generic.ts`, `src/main/extract/testing.ts`
- Test: `src/main/extract/meta.test.ts`, `src/main/extract/generic.test.ts`

**Interfaces:**
- Produces:
  - `type Fetcher = (url: string, init?: RequestInit) => Promise<Response>`
  - `interface Extraction { title?: string; author?: string; caption?: string; imageUrl?: string; durationSeconds?: number }`
  - `type Extractor = (url: string, fetch: Fetcher) => Promise<Extraction>`. It returns `{}` for "nothing useful" and throws for a failure, as defined in "Decisions".
  - `decodeEntities(text: string): string`, which handles `&amp; &lt; &gt; &quot; &#39; &apos; &nbsp;` plus decimal and hex numeric references.
  - `parseMeta(html: string): { tags: Map<string, string>; title: string | null }`. Keys are the lowercased `property` or `name` of each `<meta>`, and the first `content` wins. Attributes may come in any order, with either quote style. `title` is the decoded `<title>` text.
  - `readTextCapped(response: Response, maxBytes: number): Promise<string>`, which stops reading and cancels the body at `maxBytes`.
  - `extractGeneric: Extractor`
  - `fakeResponse(body: string, init?: { status?: number; url?: string; contentType?: string }): Response` in `testing.ts`. It sets `url` with `Object.defineProperty`, because constructed responses have an empty one.

`extractGeneric(url, fetch)`:

1. `fetch(url, { headers: { 'User-Agent': 'Twitterbot/1.0', 'Accept-Language': 'en-US,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(15_000) })`.
2. Status 429 or 500 and up: throw `new Error('HTTP <status>')`. Any other non-2xx: return `{}`.
3. The final `response.url` path starts with `/accounts/login` or `/login`: return `{}`.
4. `content-type` does not include `html`: return `{}`.
5. Read at most 3 MB with `readTextCapped`, then call `parseMeta`.
6. `title` = `og:title` ?? `twitter:title` ?? `<title>`. `caption` = `og:description` ?? `twitter:description` ?? `description`. `imageUrl` = `og:image` ?? `og:image:url` ?? `twitter:image`, resolved against the final URL and kept only when it is `http:` or `https:`. `author` = `author` ?? `article:author` when that is not a URL.
7. Clean up. Collapse whitespace and trim. Drop `title` when it equals `og:site_name` or any of `Facebook`, `Instagram`, `Login • Instagram`, `TikTok - Make Your Day`, `X`, `Reddit`, `Pinterest`, `YouTube`, ignoring case. When the title is `TikTok · <name>`, move `<name>` to `author` and drop the title. Drop `caption` when it equals `title`. Cut `title` to 300 characters and `caption` to 2,000. Omit empty fields.

- [ ] **Step 1: Write the failing tests**

`meta.test.ts`: `reads og tags in either attribute order`, `first tag wins`, `decodes entities` (`'Tom &amp; Jerry &#8217;s &#x2014;'` → `'Tom & Jerry ’s —'`), `reads the title tag`, `stops reading at the cap` (a 5 MB streamed body with a 1 MB cap returns at most 1 MB and cancels the stream).

`generic.test.ts`, each with a fake `Fetcher` built from `fakeResponse`:

```ts
test('facebook post from preview tags', async () => {
  const html = `<title>Facebook</title>
    <meta property="og:title" content="Rebengga - Ok lang yan Chovy at least nakaabot na finals,...">
    <meta property="og:description" content="Ok lang yan Chovy at least nakaabot na finals, 2027 is the year??">
    <meta property="og:image" content="https://scontent.fmnl25-4.fna.fbcdn.net/v/abc.jpg">`
  expect(await extractGeneric(FB_URL, fetchReturning(html, { url: FB_URL }))).toEqual({
    title: 'Rebengga - Ok lang yan Chovy at least nakaabot na finals,...',
    caption: 'Ok lang yan Chovy at least nakaabot na finals, 2027 is the year??',
    imageUrl: 'https://scontent.fmnl25-4.fna.fbcdn.net/v/abc.jpg'
  })
})
```

Also:
- `sends the Twitterbot user agent`
- `instagram login redirect gives nothing` (final URL `https://www.instagram.com/accounts/login/?next=...`, with a login-page description → `{}`)
- `drops a placeholder title` (`<title>Facebook</title>` and nothing else → `{}`)
- `tiktok title becomes the author` (`og:title` `TikTok · jeoleeverse` → `{ author: 'jeoleeverse', imageUrl }`)
- `falls back to the title tag and description` (marwieang page → title `Resources · Mar Wie Ang` plus caption)
- `resolves and filters image urls` (`/img/a.png` → absolute; `//cdn.example.com/a.png` → `https:`; `data:` and `javascript:` → no `imageUrl`)
- `404 gives nothing`, `503 throws`, `429 throws`, `network error throws`, `non-html gives nothing`

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/main/extract` — Expected: FAIL.

- [ ] **Step 3: Implement `types.ts`, `meta.ts`, `generic.ts`, and `testing.ts`.**

- [ ] **Step 4: Run the tests**

Run: `npm test -- src/main/extract` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: generic preview-tag extractor"
```

---

### Task 4: YouTube extractor

**Files:**
- Create: `src/main/extract/youtube.ts`
- Test: `src/main/extract/youtube.test.ts`

**Interfaces:**
- Consumes: `Extractor`, `Fetcher`, `extractGeneric` (Task 3), `parseLink` (Phase 1).
- Produces: `extractYouTube: Extractor`, and `youTubeVideoId(url: string): string | null`, which reads `v` from `parseLink(url).normalizedUrl` on `youtube.com/watch`.

`extractYouTube(url, fetch)`:

1. No video ID: return `extractGeneric(url, fetch)`.
2. GET `https://www.youtube.com/oembed?format=json&url=` + the encoded `https://www.youtube.com/watch?v=<id>`. Status 401, 403, or 404 (private or removed): return `{}`. 429 or 5xx: throw. Otherwise read `title`, `author_name` as `author`, and `thumbnail_url` as `imageUrl`.
3. GET `https://www.youtube.com/watch?v=<id>` with `User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36` and `Accept-Language: en-US`, capped at 3 MB. Read `/"lengthSeconds":"(\d+)"/` as `durationSeconds`. Any failure at this step leaves `durationSeconds` out and does not throw, because step 2 already succeeded.

- [ ] **Step 1: Write the failing tests**

- `video from oembed and watch page`: oEmbed JSON `{"title":"Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)","author_name":"Rick Astley","thumbnail_url":"https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"}` and a page containing `"lengthSeconds":"213"` give exactly those three fields plus `durationSeconds: 213`.
- `youtu.be and shorts links use the same video id` (`youTubeVideoId('https://youtu.be/abc123?si=x')` and `.../shorts/abc123` → `'abc123'`)
- `the home page falls back to the generic extractor` (`https://www.youtube.com/` makes one request, with the Twitterbot agent)
- `a private video gives nothing` (oEmbed 401 → `{}`)
- `a watch page failure keeps the oembed fields`
- `oembed 503 throws`

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/main/extract/youtube` — Expected: FAIL.

- [ ] **Step 3: Implement `youtube.ts`.**

- [ ] **Step 4: Run the tests**

Run: `npm test -- src/main/extract` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: YouTube extractor with title, channel, thumbnail, and length"
```

---

### Task 5: Media files and the `sap-media:` protocol

**Files:**
- Create: `src/main/media/files.ts`, `src/main/media/protocol.ts`
- Modify: `src/main/index.ts`, `src/renderer/index.html`
- Test: `src/main/media/files.test.ts`

**Interfaces:**
- Consumes: `Fetcher` (Task 3).
- Produces:
  - `sniffImageType(bytes: Uint8Array): 'png' | 'jpg' | 'gif' | 'webp' | null`. PNG `89 50 4E 47 0D 0A 1A 0A`. JPEG `FF D8 FF`. GIF `GIF87a` or `GIF89a`. WebP `RIFF` at 0 and `WEBP` at 8.
  - `downloadImage(url: string, fetch: Fetcher, root: string, name: string): Promise<string | null>` writes `thumbnails/<name>.<ext>` under `root` and returns that relative path. It returns `null`, never throws, on any failure: a non-2xx status, more than 10 MB, an unknown type, or a timeout of 15 s.
  - `writeScreenshot(bytes: Uint8Array, root: string): string | null` writes `screenshots/<uuid>.<ext>` and returns the relative path. It returns `null` for an unknown type or more than 25 MB.
  - `deleteMedia(root: string, relativePath: string): void`, which ignores a missing file.
  - `resolveMediaPath(root: string, relativePath: string): string | null` returns an absolute path only when the path is inside `root/thumbnails` or `root/screenshots` after normalizing.
  - `registerMediaScheme(): void`, called before `app.whenReady`, registers `sap-media` with `{ standard: true, secure: true, supportFetchAPI: true }`.
  - `handleMediaProtocol(root: string): void` serves `sap-media://local/<relativePath>` through `resolveMediaPath` and `net.fetch(pathToFileURL(path))`, and returns 404 otherwise.

In `index.html` the CSP's `img-src` becomes `'self' data: blob: sap-media:`.

- [ ] **Step 1: Write the failing tests**

In a temp folder from `mkdtempSync`:
- `sniffs the four image types`, and `returns null for svg and text` (`<svg xmlns=...>` bytes → `null`)
- `downloads an image to thumbnails`, which returns `thumbnails/save1.jpg` with the bytes on disk
- `rejects svg and oversize images`: an SVG body served as `image/png` gives `null`, and so does an 11 MB body. Neither leaves a file.
- `writes a screenshot with a uuid name` (matches `/^screenshots\/[0-9a-f-]{36}\.png$/`)
- `resolveMediaPath refuses to leave the folder`: `thumbnails/a.jpg` resolves, while `../library.db`, `thumbnails/../../x`, `/etc/passwd`, and `library.db` give `null`.

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/main/media` — Expected: FAIL.

- [ ] **Step 3: Implement `files.ts` and `protocol.ts`, and call both protocol functions from `index.ts`, with `root = app.getPath('userData')`.**

- [ ] **Step 4: Run the tests**

Run: `npm test -- src/main/media` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: thumbnail and screenshot files served through sap-media"
```

---

### Task 6: The extract step, wiring, and Retry

**Files:**
- Create: `src/main/extract/step.ts`
- Modify: `src/main/index.ts`, `src/main/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`
- Test: `src/main/extract/step.test.ts`

**Interfaces:**
- Consumes: `Step` (Task 2), `extractGeneric` (Task 3), `extractYouTube` (Task 4), `downloadImage` (Task 5), `SavesRepo.applyExtraction` (Task 1).
- Produces:
  - `createExtractStep(deps: { fetch: Fetcher; saves: SavesRepo; mediaRoot: string; extractors?: { youtube: Extractor; generic: Extractor } }): Step`
  - `Api.saves.retry(id: string): Promise<void>`, on channel `saves:retry`.

`extract(save)`:

1. No `url`: return `'done'`.
2. Run `extractYouTube` when `platform === 'youtube'`, otherwise `extractGeneric`. A throw propagates to the queue.
3. When `imageUrl` is set, `downloadImage(imageUrl, fetch, mediaRoot, save.id)`.
4. `saves.applyExtraction(save.id, { title, author, caption, durationSeconds, thumbnailPath })`, passing only the defined fields.
5. Return `'done'` when any of `title`, `caption`, `thumbnailPath`, or `durationSeconds` was found, or when the save has a `screenshotPath`. Otherwise return `'empty'`.

Wiring in `index.ts`: create the queue with `steps: { extract: createExtractStep({ fetch: globalThis.fetch, saves, mediaRoot }) }` and `onSaveChanged: () => main.send(CHANNELS.savesChanged, undefined)`. Call `queue.start()` after `registerIpc`, and `queue.stop()` in `will-quit` before `db.close()`. In `ipc.ts`, `savesCreateLink` calls `queue.enqueue(save.id)` for a new save, never for a duplicate. `saves:retry` calls `queue.enqueue(id)` for an existing save.

- [ ] **Step 1: Write the failing tests**

With fake extractors and a fake fetch that serves an image:
- `uses the youtube extractor for youtube saves`
- `stores fields and the thumbnail`: the save has `title` and `thumbnailPath: 'thumbnails/<id>.jpg'`, and the result is `'done'`.
- `nothing found is empty`
- `a screenshot save with nothing found is done`
- `a save without a link is done and makes no request`
- `an extractor throw propagates`
- `a failed image download still keeps the text fields`

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/main/extract/step` — Expected: FAIL.

- [ ] **Step 3: Implement `step.ts`, the wiring, and the `retry` channel.**

- [ ] **Step 4: Verify**

Run: `npm run typecheck && npm test` — Expected: no errors, all pass.

Run: `npm run dev`. Within 30 seconds, the saves from before Phase 2 fill in, matching the gate A table: Pinterest gets a title and image, Facebook a title, caption, and image, TikTok an author and image, marwieang.com a title and caption, and Instagram becomes partial. Check with `sqlite3 ~/Library/Application\ Support/save-and-plan-dev/library.db "SELECT platform, status, title, author, thumbnail_path FROM saves"`.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: extract step runs for every save, with retry"
```

---

### Task 7: Saving screenshots

**Files:**
- Modify: `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/windows/saveWindow.ts`, `src/renderer/src/SaveView.tsx`, `src/renderer/src/save.css`, `src/renderer/src/MainView.tsx`

**Interfaces:**
- Consumes: `SavesRepo.createScreenshot` (Task 1), `JobQueue.enqueue` (Task 2), `writeScreenshot` and `deleteMedia` (Task 5).
- Produces:
  - `Api.saves.createScreenshot(input: { image: Uint8Array; url: string; note: string }): Promise<CreateSaveResult>`, on channel `saves:createScreenshot`.
  - `Api.saveWindow.openWithImage(image: Uint8Array): void`, on channel `saveWindow:openWithImage`.
  - The `saveWindow.onOpen` payload gains `image: Uint8Array | null`. `SaveWindow.open(url, image?)` passes it along.

`saves:createScreenshot` in `ipc.ts`:

1. Reject a non-`Uint8Array` image with `invalid_image`.
2. Reject a non-empty `url` that `parseLink` refuses with `invalid_url`, before writing anything.
3. Call `writeScreenshot`. On `null`, return `invalid_image`.
4. Call `createScreenshot`. When it returns `duplicate` without `attached`, `deleteMedia` the new file. When it returns `invalid_url` or `failed`, delete the new file too.
5. `enqueue` a new save, or an existing save whose screenshot was just attached. Then behave like `savesCreateLink`: hide the save window, highlight and show the main window for a duplicate, and send `savesChanged`.

Save window:
- Pasting an image into the save window attaches it. The paste carries `clipboardData.files[0]` with an `image/` type. Opening with `image` attaches it too.
- With an image attached, a 24 × 24 thumbnail with radius `r-xs` replaces the link icon in the top row, and the link field's placeholder reads "Add the post's link (optional)". Enter calls `createScreenshot`. Without an image, Enter calls `createLink`, as before.
- `invalid_image` shows "That image can't be saved. Use a PNG, JPEG, GIF, or WebP." in the footer.

Main window: dropping one image file anywhere in the window reads its bytes and calls `saveWindow.openWithImage`. Drops of anything else are ignored. While an image file is dragged over the window, `dragover` calls `preventDefault`, so the drop is allowed.

- [ ] **Step 1: Implement the channel, the save window changes, and the drop.**

- [ ] **Step 2: Verify types and tests**

Run: `npm run typecheck && npm test` — Expected: no errors, all pass.

- [ ] **Step 3: Verify by hand**

Run: `npm run dev`

1. Take a screenshot with ⌘⇧4 and drag its floating thumbnail onto the main window. Expected: the save window opens with the image, and Enter adds a card with that image.
2. Copy an image (⌃⌘⇧4), press ⌃⌥S, press ⌘V in the note field. Expected: the image attaches. Enter saves it.
3. Save a screenshot with the Instagram reel's link. Expected: no new card. The existing Instagram save shows the screenshot and leaves partial.
4. Drag a `.txt` file onto the window. Expected: nothing happens.
5. Run `ls ~/Library/Application\ Support/save-and-plan-dev/screenshots`. Expected: one file per saved screenshot, with no leftovers from step 3.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: save screenshots by drop or paste, alone or with a link"
```

---

### Task 8: Cards show details, processing, and partial

**Files:**
- Modify: `src/renderer/src/SaveCard.tsx`, `src/renderer/src/MainView.tsx`, `src/renderer/src/library.css`, `src/renderer/src/lib/format.ts`
- Test: `src/renderer/src/lib/format.test.ts`

**Interfaces:**
- Consumes: the `Save` fields from Task 1, and `Api.saves.retry` (Task 6).
- Produces:
  - `formatDuration(seconds: number): string` gives `Math.max(1, Math.round(seconds / 60))` + `' min'`.
  - `mediaUrl(relativePath: string): string` gives `'sap-media://local/' + relativePath`.
  - `photoOf(save: Save): string | null` gives `screenshotPath ?? thumbnailPath`.

Card, following `docs/design-system.md` section 7, "Save card":
- The root becomes an `<article>` with two sibling buttons, because Retry can't sit inside the open button. The open button wraps the photo, title, note, and meta, and opens the original link (for a screenshot-only save, it does nothing). The Retry button is a small secondary button in the partial tile.
- The tile shows the first of these that applies:
  - **Photo:** an `<img>` from `mediaUrl(photoOf(save))` with `object-fit: cover`, which fades in (opacity 0 to 1, blur 2 px to 0, 200 ms) on load.
  - **Processing:** a `tile` fill with the 1.4 s light sweep.
  - **Partial:** a `tile` fill with one line in 13 px `label2`, plus Retry.
  - **Note:** the note tile from today.
  - **Empty:** the empty tile from today.
- Partial copy is "Instagram needs a login to show posts. Add a screenshot to keep this one." for Instagram, and "Couldn't read this post. Your link and note are saved." for everything else.
- A duration badge, `formatDuration(durationSeconds)`, sits on the photo when `durationSeconds` is set.
- Title: `title ?? caption ?? displayUrl(url)`, with "Processing…" in `label2` while processing and nothing else is known. The note sits under the title when the tile shows a photo.
- Meta: platform, author, date, and then "Partial" for partial saves, each present only when known, joined with " · ".
- The sidebar source rows and the source folder cards use `photoOf` of the source's newest saves when one exists. Otherwise they use today's placeholders.

- [ ] **Step 1: Write the failing tests**

`formatDuration(213)` → `'4 min'`, `formatDuration(20)` → `'1 min'`, `formatDuration(1080)` → `'18 min'`, `mediaUrl('thumbnails/a.jpg')` → `'sap-media://local/thumbnails/a.jpg'`, and `photoOf` prefers the screenshot.

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- src/renderer` — Expected: FAIL.

- [ ] **Step 3: Implement the helpers and the card states.**

- [ ] **Step 4: Verify**

Run: `npm run typecheck && npm test` — Expected: no errors, all pass.

Run: `npm run dev`, then save `https://www.youtube.com/watch?v=dQw4w9WgXcQ`. Expected: a processing card that becomes the video's thumbnail with a "4 min" badge, the title, and "YouTube · Rick Astley · <date>". With Reduce Motion on in System Settings, no sweep runs.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: cards show thumbnails, length, processing, and partial with retry"
```

---

### Task 9: Phase acceptance

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1: Run the automated checks**

Run: `npm run typecheck && npm test` — Expected: no errors, all pass.

- [ ] **Step 2: Run the roadmap's four acceptance checks with the owner**

Run: `npm run dev`

1. Save a YouTube link. Within 30 seconds it shows its real title, channel, thumbnail, and length.
2. Save the Instagram reel link. Within 30 seconds it shows the reel's picture, caption, and author. A private or deleted post ends partial and keeps the link and note.
3. Turn Wi-Fi off, save two links, and quit right away with ⌘Q. Turn Wi-Fi on and start the app. Both finish processing without being touched.
4. Drag a screenshot in. It appears in the list with its image.

Then check the privacy constraint once. With Little Snitch or `nettop -p <pid>` running, save one Pinterest link. The only hosts contacted are `ph.pinterest.com` and `i.pinimg.com`.

- [ ] **Step 3: Tick the Phase 2 work items** that passed. Leave a failed check as unticked work with a one-line note.

- [ ] **Step 4: Commit**

```bash
git add planning/save-and-plan-roadmap.md && git commit -m "docs: tick Phase 2 in roadmap"
```
