# Phase 8: Export and two-week trial. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Export library…" in the menu bar writes the database and every image to a folder you pick, and copying that folder into a fresh install brings the library back. Then the installed app gets measured against the design's targets before the two-week trial starts.

**Architecture:** One main-process function, `exportLibrary`, builds the export. It writes into a hidden `.partial` folder and renames it when everything is in, so a failed export leaves nothing half-done. `VACUUM INTO` gives a consistent copy of the live database while the app keeps running. The copy then has the Gemini key deleted, because the key is encrypted with this Mac's Keychain and can't be decrypted anywhere else. The tray menu item opens the folder picker in main, so the renderer never handles a path.

**Tech Stack:** Electron (`dialog`, `shell`), better-sqlite3, `node:fs/promises`, Vitest. No new dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-26, section 9's targets, the "Mac dies" risk row) and [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md) ("Phase 8", and Phase 1's open speed item).

## Global constraints

- Everything in the earlier plans' Global Constraints still holds. The Gemini key never reaches the renderer, logs, or stored error text, and is never written to disk unencrypted. After this plan, it is never written to an export at all.
- The library stays on the Mac. Export writes only to the folder the person picks.
- Copy for the menu and dialogs: "Export library…", "Export", "Exported to <folder name>.", "Couldn't export the library." followed by the reason.

## Decisions this plan adds to the design

- **A folder, not a zip.** FR-26 allows either. A folder needs no new dependency and can be opened and checked in Finder.
- **The folder** is named `Save and Plan export 2026-11-15 15.42`. A name already taken gets ` 2`, ` 3`, and so on. It holds `library.db`, `screenshots/`, `thumbnails/`, and `README.txt`.
- **No Gemini key in the export.** A restored library asks for the key again in Settings. Search falls back to keywords until it's back. Embeddings and descriptions are kept, so nothing needs re-processing.
- **Restore is by hand,** as the roadmap's acceptance check says. Quit the app, then copy the folder's contents into `~/Library/Application Support/Save and Plan`. `README.txt` gives these steps. A restore command waits until an export has actually been needed.
- **The menu-bar menu** gets the menu item, after "Save a link…". It works with the main window closed, where the app spends most of its time.
- **An export inside the app's own data folder is refused,** because copying `screenshots/` into itself never ends.

## Review focus

1. **A large library.** Hundreds of MB of screenshots must not freeze the app. The copy uses `fs/promises`, and only `VACUUM INTO` is synchronous. (Task 1: `exportLibrary` returns a Promise and uses `cp` from `node:fs/promises`.)
2. **A failure partway through,** such as a full disk or a removed drive, leaves no folder that looks complete. (Task 1 test: `a failed copy leaves no export folder`.)
3. **The key never appears in the export,** including the rejected flag. (Task 1 test: `the export has no Gemini key`, which searches the file's bytes for the plain and encrypted values.)
4. **Exporting twice in the same minute** keeps both exports. (Task 1 test: `a second export the same minute gets a new name`.)
5. **A restored copy opens with every save, plan, and image.** (Task 1 test: `a restored copy has the library`.)

---

### Task 1: Export the library to a folder

**Files:**
- Create: `src/main/library/export.ts`
- Test: `src/main/library/export.test.ts`

**Interfaces:**
- Consumes: `openDatabase` from `../db/database`, `createSavesRepo`, `createPlansRepo`, `createSettingsStore` (tests only), and the `settings` table keys `gemini.key` and `gemini.keyRejected`.
- Produces: `exportLibrary(deps: { db: Database.Database; mediaRoot: string; destination: string; now: Date }): Promise<string>`. It resolves to the new folder's full path. It rejects with `Error('The export folder is inside the app's data folder')` when `destination` is `mediaRoot` or inside it. On any other failure it removes the `.partial` folder and rethrows.

- [ ] **Step 1: Write the failing tests.** Each test builds a temporary `mediaRoot` holding a real `library.db` with 2 link saves, 1 screenshot save, a plan of 2 items, a stored `gemini.key` of `ENCRYPTED-KEY-VALUE`, a `screenshots/a.png` and a `thumbnails/b.jpg`.
  - `exports the database, images, and readme`: the result is `<destination>/Save and Plan export 2026-11-15 15.42` for `now = new Date(2026, 10, 15, 15, 42)`. It holds `library.db`, `README.txt`, and both image files, byte for byte. No `.partial` folder is left behind.
  - `the export has no Gemini key`: the exported settings table has no `gemini.key` or `gemini.keyRejected` row. The exported file's bytes don't contain `ENCRYPTED-KEY-VALUE`. The live database still has its key.
  - `a restored copy has the library`: copy the export's contents into a new empty folder and open it with `openDatabase`. The saves repo lists 3 saves, the plan has 2 items, and the screenshot save's `screenshotPath` resolves to a file in the new folder.
  - `a second export the same minute gets a new name`: two exports with the same `now` give `… 15.42` and `… 15.42 2`, and both are complete.
  - `refuses a folder inside the data folder`: `destination = join(mediaRoot, 'screenshots')` rejects, and nothing is written.
  - `a failed copy leaves no export folder`: make `thumbnails/b.jpg` unreadable with `chmod 000`. The export rejects, and `destination` ends up empty.
  - `exports a library with no images`: a library with no image folders still exports, with `library.db` and `README.txt` only.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/library`. Expected: FAIL, because the module doesn't exist.
- [ ] **Step 3: Implement.** The order is fixed:
  1. Pick the free name.
  2. `mkdir <name>.partial`.
  3. `db.prepare('VACUUM INTO ?').run(<partial>/library.db)`.
  4. Open that copy, delete the two key rows, then `VACUUM` and close it, so the deleted value leaves no trace in free pages.
  5. Copy `screenshots/` and `thumbnails/` if present, using `cp(..., { recursive: true })`.
  6. Write `README.txt`.
  7. `rename` the partial folder to the final name.

  The `README.txt` text, exactly:

  ```
  Save and Plan library export, made <dayLabel> at <HH:MM>.

  To restore it on a Mac:
  1. Quit Save and Plan from its menu bar icon.
  2. Open ~/Library/Application Support/Save and Plan in Finder (Go > Go to Folder).
  3. Copy library.db, screenshots, and thumbnails from this folder into it, replacing what's there.
  4. Open Save and Plan, then add your Gemini key again in Settings. The key isn't included in exports.
  ```

- [ ] **Step 4: Run** `pnpm exec vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: export the library to a folder`

### Task 2: "Export library…" in the menu bar

**Files:**
- Modify: `src/main/appShell.ts`, `src/main/appShell.test.ts`, `src/main/index.ts`

**Interfaces:**
- Consumes: `exportLibrary` (Task 1).
- Produces: `TrayActions.exportLibrary(): void`. In `trayTemplate`, the item `{ label: 'Export library…', click: act.exportLibrary }` comes right after "Save a link…".

- [ ] **Step 1: Write the failing test.** Extend `each item runs its action` so that clicking "Export library…" calls `exportLibrary` once. Also assert the label order: Open, Save a link…, Export library….
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/appShell.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the action in `index.ts`.
  - It runs `dialog.showOpenDialog` with `properties: ['openDirectory', 'createDirectory']`, `buttonLabel: 'Export'`, and `title: 'Export library'`. Canceling does nothing.
  - It then awaits `exportLibrary` with the picked folder and `new Date()`.
  - On success, `shell.showItemInFolder(path)` opens Finder on the export.
  - On failure, `dialog.showMessageBox` shows `type: 'warning'`, `message: "Couldn't export the library."`, and `detail: error.message`.
  - A second click while an export runs does nothing.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Check by hand in `pnpm dev`.** Export to the Desktop and Finder opens on the new folder. Export again into the export folder itself and it gets a second name. Cancel the picker and nothing happens.
- [ ] **Step 6: Commit** `feat: Export library in the menu bar`

### Task 3: Measure the installed app

**Files:**
- Create: `scripts/memory.mjs`
- Modify: `planning/save-and-plan-roadmap.md`

**Interfaces:**
- Produces: `node scripts/memory.mjs`. It prints the total resident memory in MB of every process whose command path contains `Save and Plan.app`, plus the process count. It reads them from `ps -axo rss=,command=`.

- [ ] **Step 1: Write `scripts/memory.mjs`.** Run it with the app closed. Expected: `0 processes, 0 MB`.
- [ ] **Step 2: Back up, then install.**
  - Quit the installed app.
  - Copy `~/Library/Application Support/Save and Plan` to `~/Desktop/Save and Plan backup 2026-11-15`. The new build runs migration 8 on the real library at first launch.
  - Run `pnpm build:mac`, then drag the new app into Applications.
- [ ] **Step 3: Measure, with each number recorded:**
  - **Save window speed:** quit the app and start it from Terminal with `SAP_TIMING=1 "/Applications/Save and Plan.app/Contents/MacOS/Save and Plan"`. Press Ctrl+Option+S 5 times, and record each `save window shown in <n> ms` line. Target: every one under 300 ms. This closes Phase 1's open item.
  - **Search speed:** in the same session, run 5 searches and record each `search ranked in <n> ms` line. Also record the 5,000-save benchmarks from `keyword.test.ts` and `semantic.test.ts`. Target: under 500 ms, not counting the embedding call.
  - **Idle memory:** close the main window and wait 5 minutes, then run `node scripts/memory.mjs`. Target: under 300 MB.
  - **Gemini cost:** open AI Studio's usage page for the key's project. On the free tier the bill is $0, so record the request counts for the day instead.
- [ ] **Step 4: Export the real library** with "Export library…", then check `README.txt` and the image counts in Finder.
- [ ] **Step 5: Update the roadmap.**
  - Tick Phase 8's export and targets items, and Phase 1's speed item, recording each number.
  - If a target fails, record the number and add a work item to Phase 8 instead of ticking it.
  - Leave the two-week trial unticked, with its start date.
- [ ] **Step 6: Commit** `docs: Phase 8 export and measurements`

## After this plan

The two-week trial is the person's to run. Save and plan with the app instead of Messenger from the start date. Then answer section 1's success criteria in `design.md` with yes or no and notes, and tick the last roadmap item.
