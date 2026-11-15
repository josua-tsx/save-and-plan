# Plan: settings redesign

Spec: [`2026-11-15-settings-redesign.md`](../specs/2026-11-15-settings-redesign.md). Branch `settings`.

## Task 1: import

- `src/main/library/import.ts`: `importLibrary({ db, mediaRoot, source })` returns `{ ok: true; added; skipped; processing: string[] }` or `{ ok: false; error: 'not_export' | 'newer' }`.
- Reads the export's `user_version` read-only first. Missing `library.db` or no `saves` table is `not_export`. A version above `MIGRATIONS.length` is `newer`.
- Copies the export's database to a scratch folder and runs `openDatabase` on the copy, so old exports gain every column.
- Attaches the copy. New saves are rows whose ID and normalized link aren't in the library. Copies their images first, then inserts every column in one transaction. Images missing from the export become null paths. A failed insert deletes the images it copied.
- Folders merge by name ignoring case. Memberships map each export save to the library save with its ID or link, then `INSERT OR IGNORE`.
- Tests in `import.test.ts`, built on `exportLibrary` so the input is a real export.

Verify: `pnpm exec vitest run src/main/library`. Commit `feat: import a library export`.

## Task 2: theme and IPC

- `src/main/appearance.ts`: `readAppearance(settings)` returns `'system' | 'light' | 'dark'`, unknown as `system`. Main applies it to `nativeTheme.themeSource` at startup and on change.
- `window.api.settings`: `appearance()`, `setAppearance(value)`, `exportLibrary()`, `importLibrary()`. The last three only from the settings window. Export reuses the menu bar's function and reveals the folder. Import opens a folder picker, enqueues processing saves, and sends `savesChanged`.

Verify: tests, typecheck. Commit `feat: appearance, export, and import over IPC`.

## Task 3: the window

- `SettingsView.tsx`: tabs General, Library, AI. General has the segmented Appearance control and the shortcut field. Library has the two buttons and a status line. AI is the current form.
- The shortcut capture moves into a shared `ShortcutField`, used by Settings and the banner.
- `settingsWindow.ts` grows to fit the tallest tab.
- `.filter-menu`: `appearance: none`, a chevron background 10px from the right, 28px right padding.

Verify in dev: theme switch with macOS dark, export then import, menu padding. Commit `feat: settings with General, Library, and AI tabs`, then merge.
