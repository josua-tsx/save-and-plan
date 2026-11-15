# Phase 4: Find saves by describing them. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** You type what you remember in the library's search field and the right save comes up near the top, with status and source filters beside it. Keyword search works now. Search by meaning joins it once gate B passes.

**Architecture:** An FTS5 table mirrors each save's text through triggers, so the index can't fall out of date. The main process answers `saves.search(query)` with save IDs, best match first. The renderer keeps loading the full list as it does today, and orders and filters it locally with those IDs. That keeps one source of save data in the window. The Gemini block adds an `embed` queue step, a query embedding, and a merge of both rankings.

**Tech Stack:** Electron, electron-vite, React, TypeScript, better-sqlite3 (FTS5), Vitest. No new dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-13 to FR-16, section 9 speed and offline rows, "Search") and [`docs/design-system.md`](../../design-system.md) (Library layout, Search field, Search reorder motion, section 9 copy). Roadmap: "Phase 4" in [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md).

## Global constraints

- Everything in the earlier plans' Global Constraints still holds.
- Tasks 1 to 4 make no network calls. Search runs on the local database.
- Results appear within 500 ms for 5,000 saves, not counting the query embedding.
- An exact tool name typed from a note returns that save first (FR-14).
- The search field placeholder is "Describe what you remember…", with the real ellipsis character.

## Decisions this plan adds to the design

- The index covers note, title, author, caption, summary, tags, extracted text, and image description. Column weights for ranking: title 5, note 4, tags 3, summary 2, everything else 1.
- The query is split into words (letters and digits, Unicode-aware). A short list of common English words is dropped. The remaining words are joined with OR, and the last word also matches as a prefix, so results update while you type. A save that contains the whole query as a phrase ranks above every other match. OR instead of AND, because a described search like "subtitles that highlight words" rarely matches every word.
- Punctuation and FTS5 syntax in the query (`"`, `*`, `NEAR`, `-`, `:`) never reach FTS5 as syntax. Each word is quoted.
- The status menu offers "Any status", "Not done", and "Done". "Planned" and "Not planned" arrive in Phase 5, when plans exist.
- The library's source menu and the sidebar's source rows set the same filter.
- Search runs 150 ms after typing pauses. Tiles appear in their new order without the reorder animation. The animation is listed under the design system's motion rules and is deferred to the Phase 4 polish pass.
- Gated: search text for embeddings uses the same fields as the keyword index, in the same order, capped at 8,000 characters. A save is embedded again whenever that text changes. The step compares a hash of the text before calling Gemini.

## Review focus

1. **Odd queries:** an empty query, only spaces, only punctuation, `"`, `*`, `NEAR(`, and emoji must not throw or return everything. Test in Task 1 (`queries with syntax characters are safe`).
2. **A save's text changes after it is indexed:** a summary arriving from the queue must be searchable right away. Test in Task 1 (`finds text added after saving`).
3. **Accents and case:** "cafe" finds "Café", and "FIGMA" finds "Figma". Test in Task 1.
4. **A large library:** 5,000 saves searched within the time limit. Test in Task 1 (`searches 5000 saves quickly`).
5. **Filters that hide every result:** the empty state says so instead of showing "No saves yet". Test in Task 3 (`no matches reads differently from an empty library`).

---

## File structure

```
src/main/db/database.ts             migration 4: saves_fts and its triggers
src/main/search/keyword.ts          toMatchQuery, createKeywordSearch
src/shared/api.ts, src/preload/index.ts, src/main/ipc.ts   saves.search
src/renderer/src/lib/library.ts     LibraryFilter, filterSaves
src/renderer/src/LibraryToolbar.tsx search field and the two menus
src/renderer/src/MainView.tsx       filter state, search calls, empty states
src/renderer/src/HomeView.tsx       toolbar search field that opens the library
-- gated on gate B --
src/main/search/searchText.ts       buildSearchText
src/main/ai/embed.ts                embedText, createEmbedStep
src/main/search/semantic.ts         cosine ranking, mergeRankings, search with fallback
```

---

### Task 1: Keyword index and search

**Files:**
- Create: `src/main/search/keyword.ts`
- Modify: `src/main/db/database.ts`
- Test: `src/main/search/keyword.test.ts`, `src/main/db/database.test.ts`

**Interfaces:**
- Produces:
  - Migration 4, an external-content FTS5 table kept in sync by triggers, then filled once:

```sql
CREATE VIRTUAL TABLE saves_fts USING fts5(
  title, note, tags, summary, author, caption, extracted_text, image_description,
  content='saves', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER saves_fts_insert AFTER INSERT ON saves BEGIN
  INSERT INTO saves_fts(rowid, title, note, tags, summary, author, caption, extracted_text, image_description)
  VALUES (new.rowid, new.title, new.note, new.tags, new.summary, new.author, new.caption, new.extracted_text, new.image_description);
END;
CREATE TRIGGER saves_fts_delete AFTER DELETE ON saves BEGIN
  INSERT INTO saves_fts(saves_fts, rowid, title, note, tags, summary, author, caption, extracted_text, image_description)
  VALUES ('delete', old.rowid, old.title, old.note, old.tags, old.summary, old.author, old.caption, old.extracted_text, old.image_description);
END;
CREATE TRIGGER saves_fts_update AFTER UPDATE ON saves BEGIN
  -- the delete row, then the insert row, as the two triggers above
END;
INSERT INTO saves_fts(saves_fts) VALUES ('rebuild');
```

  - `toMatchQuery(text: string): string | null`. It returns `null` when no words remain. Example: `toMatchQuery('subtitles that highlight wor')` gives `"subtitles" OR "highlight" OR "wor"*`.
  - `createKeywordSearch(db: Database.Database): { search(query: string, limit?: number): string[] }`. `limit` defaults to 200. It returns save IDs ordered by phrase match first, then `bm25(saves_fts, 5, 4, 3, 2, 1, 1, 1, 1)`. A `null` match query gives `[]`.

- [ ] **Step 1: Write the failing tests.** Use an in-memory database and a real `SavesRepo`:
  - `finds a save by its note`, `by its tags`, and `by the text read from its image`.
  - `an exact tool name from a note comes first`: three saves mention "captions". One note says "CapCut auto captions". The query `capcut` returns that save first.
  - `the whole phrase ranks first`
  - `the last word matches as a prefix`: `figm` finds "Figma".
  - `accents and case don't matter`: `cafe` finds "Café", and `FIGMA` finds "Figma".
  - `finds text added after saving`: `applyExtraction` with a summary, then search for a word in it.
  - `queries with syntax characters are safe`: `''`, `'   '`, `'?!'`, `'"'`, `'*'`, `'NEAR('`, `'a:b -c'`, and `'🍝'` each return `[]` or a list, and none throws.
  - `toMatchQuery drops common words and quotes the rest`
  - `searches 5000 saves quickly`: insert 5,000 saves in one transaction, then expect `search('pasta dinner')` to take under 100 ms.
  - In `database.test.ts`: `migration 4 indexes existing saves`. Open a version-3 database holding one save with a note, migrate it, and search finds that save.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/search src/main/db`. Expected: FAIL.
- [ ] **Step 3: Implement** migration 4 and `keyword.ts`. The common words: a, an, and, are, as, at, be, by, for, from, how, i, in, is, it, of, on, or, that, the, this, to, was, what, when, where, which, while, who, with.
- [ ] **Step 4: Run** `pnpm exec vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: keyword search over every save's text`

---

### Task 2: Search over IPC

**Files:**
- Modify: `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`

**Interfaces:**
- Consumes: `createKeywordSearch` (Task 1).
- Produces: `Api.saves.search(query: string): Promise<string[]>` on channel `saves:search`. The IPC handler accepts only a string of at most 500 characters, and returns `[]` for anything else.

- [ ] **Step 1:** Add the channel, the preload bridge, and the handler. `index.ts` creates the keyword search beside the repo and passes it to `registerIpc`.
- [ ] **Step 2: Run** `pnpm run typecheck && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `feat: saves.search over IPC`

---

### Task 3: Search field and filters in the library

**Files:**
- Create: `src/renderer/src/lib/library.ts`, `src/renderer/src/LibraryToolbar.tsx`
- Modify: `src/renderer/src/MainView.tsx`, `src/renderer/src/HomeView.tsx`, `src/renderer/src/library.css`
- Test: `src/renderer/src/lib/library.test.ts`

**Interfaces:**
- Consumes: `Api.saves.search` (Task 2).
- Produces:
  - `type StatusFilter = 'any' | 'not_done' | 'done'`
  - `interface LibraryFilter { query: string; status: StatusFilter; platform: Platform | null }`
  - `filterSaves(saves: Save[], filter: LibraryFilter, ranked: string[] | null): Save[]`. With `ranked` null (empty query), it keeps the list's order. Otherwise it keeps only ranked saves, in ranked order. It always applies `status` and `platform`.
  - `emptyMessage(filter: LibraryFilter, total: number): string`. With no saves at all: `No saves yet. Copy a link and press <shortcut>.`, the current text, so the caller passes the formatted shortcut. When a query or filter hides everything: `No saves match. Try other words or another filter.`
  - The library toolbar row follows the design system. It has the 44 px search field with the `magnifyingglass` icon and the placeholder, then an "Any status" `<select>` (Any status, Not done, Done), then an "All sources" `<select>` with All sources plus each platform that has saves.
  - Home's toolbar gets the 300 px, 30 px-tall search field. Pressing Enter opens All saves with that query.
  - The sidebar's source rows set `platform` and keep the query. Escape in the field clears the query.
- [ ] **Step 1: Write the failing tests** in `library.test.ts`:
  - `no query keeps the list order and applies filters`
  - `a query keeps ranked saves in ranked order`
  - `status and source filters apply to search results`
  - `no matches reads differently from an empty library`
- [ ] **Step 2: Run** `pnpm exec vitest run src/renderer`. Expected: FAIL.
- [ ] **Step 3: Implement** `library.ts`, the toolbar, and the wiring. `MainView` debounces the query by 150 ms and calls `saves.search` with it. A response for an older query is ignored. When `saves.onChanged` fires, the current query runs again.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: search field and filters in the library`

---

### Task 4: Check it in the running app

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1:** In `pnpm dev`, type `rick` in the library search. Rick Astley's video comes first. Type a word that appears only in a screenshot's image text, and that save shows. Set Done with a query, and the "No saves match" message appears.
- [ ] **Step 2:** Tick the roadmap items this covers. These are the FTS5 index, the filters (planned waits for Phase 5), and the keyword half of search. Record the result.
- [ ] **Step 3: Commit** `docs: Phase 4 keyword search checked`

---

## Gated on gate B

Start these only after gate B passes (Phase 3 plan, Task 8), with the embedding model it recorded as `GEMINI_EMBED_MODEL`. If gate B fails, stop and agree on another embedding provider with the owner before going further.

### Task 5: Embed every save

**Files:**
- Create: `src/main/search/searchText.ts`, `src/main/ai/embed.ts`
- Modify: `src/main/db/database.ts` (migration: `ALTER TABLE saves ADD COLUMN embedded_hash TEXT`), `src/main/db/saves.ts`, `src/main/jobs/queue.ts`, `src/main/index.ts`
- Test: `src/main/search/searchText.test.ts`, `src/main/ai/embed.test.ts`

**Interfaces:**
- Consumes: `KeyStore` (Phase 3 Task 9), `Fetcher`.
- Produces:
  - `buildSearchText(save: Save): string`. It uses the fields in the index's column order, one `Label: value` line each, and cuts the result to 8,000 characters.
  - `embedText(deps: { key: string; model: string; text: string; taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'; fetch: Fetcher }): Promise<Float32Array>`. It throws `GeminiKeyRejected` as `describeImage` does, and throws on other non-200s.
  - `SavesRepo.setEmbedding(id: string, vector: Float32Array, hash: string): void` and `SavesRepo.embeddings(): { id: string; vector: Float32Array }[]`. The vector is stored as the `embedding` BLOB of little-endian float32s.
  - `createEmbedStep(deps: { keys: KeyStore; fetch: Fetcher; saves: SavesRepo }): Step`. If the text's SHA-256 equals `embedded_hash`, it returns `done` without a request. With no key, it returns `empty`. A rejected key marks the store and returns `empty`. Otherwise it stores the vector and returns `done`.
  - `STEP_ORDER` gains `'embed'` after `'understand'`.
- [ ] **Step 1: Write the failing tests:**
  - `buildSearchText orders and caps fields`
  - `embedText sends the text and returns the vector`
  - `step: unchanged text makes no request`
  - `step: no key is empty`
  - `step: stores the vector and hash`
  - `embeddings round-trip through the blob`
- [ ] **Step 2: Run** them and watch them fail. **Step 3: Implement.** **Step 4: Run** the full suite. **Step 5: Commit** `feat: Gemini embedding for every save`

### Task 6: Search by meaning, merged with keywords

**Files:**
- Create: `src/main/search/semantic.ts`
- Modify: `src/main/ipc.ts`, `src/main/index.ts`
- Test: `src/main/search/semantic.test.ts`

**Interfaces:**
- Produces:
  - `rankBySimilarity(query: Float32Array, saves: { id: string; vector: Float32Array }[], limit = 50): { id: string; score: number }[]`, using cosine similarity, best first.
  - `mergeRankings(keyword: string[], semantic: { id: string; score: number }[]): string[]`, using reciprocal rank fusion with k = 60. An ID in the keyword list's top 3 always places above every ID that appears only in the semantic list. That keeps FR-14's exact-name guarantee.
  - `createSearch(deps: { keyword; saves; keys; fetch }): { search(query: string): Promise<string[]> }`. With no key, a failed query embedding, or no stored embeddings, it returns the keyword result alone (FR-15).
  - `saves:search` now uses `createSearch`.
- [ ] **Step 1: Write the failing tests:**
  - `rankBySimilarity orders by cosine`
  - `mergeRankings fuses both lists`
  - `a top keyword hit stays above semantic-only results`
  - `offline falls back to keywords`
  - `no key falls back to keywords`
- [ ] **Step 2: Run** them and watch them fail. **Step 3: Implement.** **Step 4: Run** the full suite. **Step 5: Commit** `feat: search by meaning merged with keyword search`

### Task 7: Acceptance

- [ ] With at least 20 real saves, "subtitles that highlight words while someone talks" finds a save noted "captions follow the speaker" in the top 3.
- [ ] Typing an exact tool name from a note returns that save first.
- [ ] With Wi-Fi off, search still returns keyword matches.
- [ ] Log the time from the query embedding returning to results showing, and confirm it is under 500 ms.
- [ ] Tick the remaining Phase 4 roadmap items and commit `docs: Phase 4 accepted`.
