# Save detail page, edit, and delete. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every card opens a page with everything the app knows about the save, where its title and note can be edited and the save deleted. Plans can be deleted from the week view.

**Architecture:** the main process owns every write. A typed title goes in the existing `title` column with a `title_edited` flag, and the extracted title is kept in a new `extracted_title` column, so the keyword index and every reader of `Save.title` get the typed title with no other change. Delete confirmations are native message boxes shown by main, as the week card's menu already is. The detail page is a new `View` kind in `MainView` that remembers the view it came from.

**Tech Stack:** Electron (`dialog`, `Menu`), better-sqlite3, React, Vitest. No new dependencies.

**Spec:** [`docs/superpowers/specs/2026-11-15-save-detail-edit-delete.md`](../specs/2026-11-15-save-detail-edit-delete.md)

## Global constraints

- Everything in the earlier plans' Global Constraints still holds.
- Migrations are append only. This plan adds migration 9.
- The window never sends a path or URL to act on. Edit and delete take a save ID.
- No red in the UI (design system section 8). Delete is a plain button. The native dialog carries the warning.
- Title limit: 200 characters. The note has no limit, as now.

## Review focus

1. **Retry after a rename** keeps the typed title. (Task 1 test: `a typed title survives extraction`.)
2. **A step finishing after its save is deleted** leaves no thumbnail behind. (Task 2 test: `a save deleted during extraction leaves no thumbnail`.)
3. **A missing image file** never fails a delete. (Task 2 test: `a missing file does not fail the delete`.)
4. **Escape inside a field** reverts the field and does not leave the page. (Task 4, by hand.)
5. **Deleting a plan** keeps all its saves. (Task 1 test: `deleting a plan keeps its saves`.)

---

### Task 1: Repository writes

**Files:** modify `src/main/db/database.ts`, `src/main/db/saves.ts`, `src/main/db/plans.ts`, and their tests.

**Interfaces, produced:**
- Migration 9 adds `extracted_title TEXT` and `title_edited INTEGER NOT NULL DEFAULT 0` to `saves`, and copies `title` into `extracted_title`.
- `SavesRepo.edit(id: string, change: { title?: string; note?: string }): Save | null`. Trims both. An empty title puts back `extracted_title` and clears the flag. Returns null for an unknown ID.
- `SavesRepo.delete(id: string): string[] | null`. Deletes the row in one transaction, so plan items and jobs go by cascade and the index by trigger. Returns the save's image paths, or null for an unknown ID.
- `applyExtraction` keeps `title` when `title_edited = 1` and always records `extracted_title`.
- `PlansRepo.ofSave(saveId: string): { id: string; name: string }[]` in plan creation order.
- `PlansRepo.delete(planId: string): boolean`.

- [ ] Tests: `a typed title survives extraction`, `clearing the typed title brings back the extracted one`, `editing finds the new title by keyword`, `delete removes the save from its plans and returns its images`, `deleting a plan keeps its saves`, `lists the plans a save is in`, and migration 9 copying existing titles.
- [ ] Implement, then run `pnpm exec vitest run src/main/db`. Commit `feat: edit and delete saves and plans in the repos`.

### Task 2: Delete with files, and the extract race

**Files:** create `src/main/library/deleteSave.ts` and its test. Modify `src/main/extract/step.ts` and its test.

**Interfaces, produced:** `deleteSave(deps: { saves: SavesRepo; mediaRoot: string }, id: string): boolean`. It calls `saves.delete`, then `deleteMedia` for each path, catching and logging file errors.

- [ ] Tests: `deletes the row and its files`, `a missing file does not fail the delete`, `a save deleted during extraction leaves no thumbnail`.
- [ ] In the extract step, after the last await, a save that no longer exists gets its new thumbnail deleted and the step returns `'done'` without writing.
- [ ] Run `pnpm exec vitest run`. Commit `feat: delete a save with its images`.

### Task 3: IPC

**Files:** modify `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`.

**Interfaces, produced:**
- `saves.edit(id, { title?, note? }): Promise<Save | null>`. Refuses non-string fields and titles over 200 characters. A changed note queues from `understand`, a changed title alone from `embed`.
- `saves.remove(id): Promise<boolean>`. Shows the confirmation, then calls `deleteSave`.
- `plans.ofSave(saveId): Promise<{ id: string; name: string }[]>`.
- `plans.planMenu(planId): Promise<void>`. A native menu with "Delete plan…", which confirms and deletes.
- Every write sends `saves:changed`.

Copy, exact:
- Save: message `Delete "<name>"?`, detail `It will be removed from <plan list>. Its images will be deleted too.`, or `Its images will be deleted too.` with no plans. Buttons `Delete`, `Cancel`.
- Plan: message `Delete "<plan>"?`, detail `Its <n> items leave the plan. The saves stay in your library.` Buttons `Delete`, `Cancel`.

- [ ] Run `pnpm run typecheck`. Commit `feat: edit and delete over IPC`.

### Task 4: Detail page

**Files:** create `src/renderer/src/SaveDetail.tsx`. Modify `MainView.tsx`, `HomeView.tsx`, `WeekView.tsx`, `Icon.tsx`, `library.css`.

- `View` gains `{ kind: 'save'; saveId: string; back: View }`. Opening records `.content`'s scroll top, and Back restores it after the view renders.
- Library and Home cards open the page. Selection keeps working through `cardClick`.
- The page follows spec D-2 in that order. Escape and Cmd+[ go back unless focus is in a field. In a field, Escape reverts and blurs.
- A save that disappears from the list sends the page back.
- The week view toolbar gets a "More" icon button that calls `plans.planMenu`.

- [ ] Run `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Check by hand in `pnpm dev`. Commit `feat: save detail page`.
