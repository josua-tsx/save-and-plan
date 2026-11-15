# Phase 3: Understand saves with AI. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every save gets the text read from its image, a one-sentence summary, and up to six tags, all stored for Phase 4's search. Once gate B passes, images also get a Gemini description.

**Architecture:** Two new queue steps run after `extract`. `read_text` runs a bundled Swift program that uses Apple Vision on the save's screenshot or thumbnail. `understand` sends the save's text to Apple's on-device model through `fm serve`, which the app starts on a Unix socket the first time it needs it. Both steps take their outside work as an injected function, so tests run with fakes. The Gemini part (key storage, settings window, `describe` step) is a separate block of tasks that starts only after gate B passes.

**Tech Stack:** Electron, electron-vite, React, TypeScript, better-sqlite3, Vitest, Swift 6 (`swiftc`, Vision). No new npm dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-9, FR-10, FR-11, FR-12, section 9, "Processing a save") and [`docs/design-system.md`](../../design-system.md) (Settings, section 9 copy). Roadmap: [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md), "Phase 3", with its edge cases in section 4.

## Global constraints

- Everything in the Phase 1 and Phase 2 plans' Global Constraints still holds.
- Commands use pnpm: `pnpm test`, `pnpm run typecheck`, `pnpm run lint`.
- Tasks 1 to 7 make no new network calls. Vision and `fm serve` run on this Mac.
- Gemini receives only an image to describe (Task 10). Nothing else leaves the Mac in this phase.
- The Gemini key never reaches the renderer after it is entered, never appears in logs, and is never written to disk unencrypted.
- A typical save is fully processed within 30 seconds. The first Vision run after a reboot takes about 28 s. Later runs take under 1 s.
- A failed AI step never loses a save and never blocks the steps after it.
- Copy follows `docs/design-system.md` section 9: sentence case, nothing red, no "error" wording.

## Decisions this plan adds to the design

- Step order: `extract`, `read_text`, `understand`. Task 10 inserts `describe` between `read_text` and `understand`, so summaries can use the description.
- A step that fails for good (4th throw) now still queues the next step, the same as `empty`. Before Phase 3 there was no next step, so this changes nothing that has shipped.
- `read_text` reads the screenshot when there is one, otherwise the thumbnail. Thumbnails carry useful text too: video title cards and page screenshots.
- An image with no text is `done`, not `empty`. An image Vision can't open is `empty`, because retrying won't help.
- YouTube transcripts stay out (gate A: the caption download needs YouTube's private player API). Summaries use the title, channel, and the video description from the watch page, which the extractor now stores as the caption.
- Apple's model sees at most 5,500 characters per save. Each field has its own cap (Task 5). Probe on 2026-11-15: a 5,000-word input returned nonsense, not an error.
- An Apple model refusal ("safety guardrails were triggered") is `empty`. An unavailable model, a missing `fm`, or a server that won't start throws, so the queue retries, as the roadmap's edge case asks.
- `fm serve` runs as the app's child process on the socket `<userData>/fm.sock` from first use until the app quits.
- Saves processed before Phase 3 are marked `processing` by migration 3, so the queue runs every step for them once, `extract` included.
- Cards with no title or caption show the summary as their title. Tags are stored but not shown. The design system gives cards no tag slot.
- Gated: the Gemini key is encrypted with Electron's `safeStorage`, whose encryption key lives in the macOS Keychain. Only the encrypted bytes are stored, in the `settings` table. This meets the security requirement: a search of the data folder for the key finds nothing. Rejected: the `security` command-line tool, which puts the key in a process argument.

## Review focus

1. **Apple Intelligence off, or `fm` missing:** `understand` throws, retries, and ends `failed`. The save ends partial with everything else kept, and Retry runs it again. Tests in Task 4 (`an unavailable model throws`) and Task 6 (`a failed step still queues the next step`).
2. **Huge text:** a 50,000-character caption or OCR result must not reach the model whole. Test in Task 5 (`caps every field`).
3. **Odd model answers:** non-JSON, `#Tags`, uppercase, duplicates, ten tags, a blank summary. Test in Task 5 (`cleans the model's answer`) and (`invalid json throws`).
4. **`fm serve` dies, or a stale socket file is left from a crash:** the next call removes the file, starts a new server, and succeeds. Tests in Task 4.
5. **A corrupt image or a helper that hangs:** a corrupt image is `empty` with one attempt, and a hang hits the 45 s limit and throws. Tests in Task 3.

---

## File structure

```
native/read-text.swift               Vision text reader, prints {"text": "..."}
scripts/build-native.mjs             compiles it to resources/bin/read-text when the source is newer
src/shared/types.ts                  Save gains extractedText, imageDescription, summary, tags
src/main/db/database.ts              migration 3
src/main/db/saves.ts                 SaveFields gains the four fields
src/main/extract/youtube.ts          caption from the watch page's shortDescription
src/main/vision/readText.ts          createTextReader, createReadTextStep
src/main/ai/appleModel.ts            fm serve lifecycle and chat()
src/main/ai/understand.ts            prompt, answer parsing, createUnderstandStep
src/main/jobs/queue.ts               new step names, failed steps hand off
src/main/index.ts                    wiring
src/renderer/src/SaveCard.tsx        summary as the title fallback
-- gated on gate B --
scripts/gate-b.mjs                   Gemini probe
src/main/ai/keyStore.ts              encrypted Gemini key
src/main/windows/settingsWindow.ts   Settings window, AI tab
src/renderer/src/SettingsView.tsx
src/main/ai/gemini.ts                describeImage
src/main/ai/describe.ts              createDescribeStep
```

---

### Task 1: Save fields

**Files:**
- Modify: `src/shared/types.ts`, `src/main/db/saves.ts`
- Test: `src/main/db/saves.test.ts`

**Interfaces:**
- Produces:
  - `Save` gains `extractedText: string | null`, `imageDescription: string | null`, `summary: string | null`, `tags: string[]` (`[]` when the column is null).
  - `SaveFields` gains `extractedText?: string`, `imageDescription?: string`, `summary?: string`, `tags?: string[]`. `applyExtraction` stores `tags` as a JSON array and keeps the coalesce rule: omitted fields keep their value.

- [ ] **Step 1: Write the failing tests** in `saves.test.ts`:

```ts
test('applyExtraction stores understanding fields and keeps the rest', () => {
  const r = repo.createLink({ url: 'https://example.com/a', note: 'pasta' })
  if (!r.ok) throw new Error('expected ok')
  repo.applyExtraction(r.save.id, { title: 'A', summary: 'A quick pasta.', tags: ['pasta', 'dinner'] })
  repo.applyExtraction(r.save.id, { extractedText: 'Step 1' })
  expect(repo.get(r.save.id)).toMatchObject({
    title: 'A', summary: 'A quick pasta.', tags: ['pasta', 'dinner'],
    extractedText: 'Step 1', imageDescription: null
  })
})
```

Update `creates a link save` to expect `extractedText: null, imageDescription: null, summary: null, tags: []`.

- [ ] **Step 2: Run** `pnpm test -- src/main/db`. Expected: FAIL on both.
- [ ] **Step 3: Implement** the type and repo changes. `toSave` parses `tags` with `JSON.parse` and falls back to `[]` for null or malformed text.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: understanding fields on saves`

---

### Task 2: YouTube description as the caption

**Files:**
- Modify: `src/main/extract/youtube.ts`
- Test: `src/main/extract/youtube.test.ts`

**Interfaces:**
- Produces: `extractYouTube` sets `caption` from the watch page's `"shortDescription":"..."` JSON string, decoded with `JSON.parse`, whitespace collapsed, cut to 2,000 characters. A missing or blank description sets nothing.

- [ ] **Step 1: Write the failing tests:** `reads the description from the watch page`. The page has `"shortDescription":"Line one\nLine \"two\" 📚"` and the test expects `caption: 'Line one Line "two" 📚'`. Also add `a long description is cut to 2000 characters`.
- [ ] **Step 2: Run** `pnpm test -- src/main/extract/youtube`. Expected: FAIL.
- [ ] **Step 3: Implement** with the pattern `/"shortDescription":"((?:[^"\\]|\\.)*)"/`. It runs in linear time, which matters because the page can be 3 MB. Read the page text once for both the length and the description.
- [ ] **Step 4: Run** `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: store the YouTube description as the caption`

---

### Task 3: Read text from images

**Files:**
- Create: `native/read-text.swift`, `scripts/build-native.mjs`, `src/main/vision/readText.ts`
- Modify: `package.json` (scripts), `.gitignore` (`resources/bin/`)
- Test: `src/main/vision/readText.test.ts`

**Interfaces:**
- Consumes: `resolveMediaPath(root, relativePath): string | null` from `src/main/media/files.ts`, and `SavesRepo.applyExtraction` (Task 1).
- Produces:
  - `read-text <image path>` prints `{"text":"line\nline"}` and exits 0. If the image can't be opened, it exits 2. Any other failure exits 1. Errors go to stderr. It uses `VNRecognizeTextRequest` with `.accurate`, `usesLanguageCorrection = true`, and `automaticallyDetectsLanguage = true`, joins the top candidate per line with `\n`, and wraps the work in `do`/`catch`. A top-level `try` crashes with exit 133.
  - `type RunHelper = (path: string, args: string[], timeoutMs: number) => Promise<{ code: number; stdout: string }>`. It rejects on a timeout or a spawn error.
  - `type TextReader = (absolutePath: string) => Promise<string | null>`. It returns `null` when the image can't be read, and the text otherwise (possibly `''`). It throws on any other failure.
  - `createTextReader(helperPath: string, run: RunHelper = execFileHelper, timeoutMs = 45_000): TextReader`
  - `createReadTextStep(deps: { readText: TextReader; saves: SavesRepo; mediaRoot: string }): Step`. With no image, or a path `resolveMediaPath` refuses, it returns `done`. With text, it stores `extractedText` (trimmed, cut to 5,000 characters) and returns `done`. For `''` it returns `done` and stores nothing. For `null` it returns `empty`.
  - `scripts/build-native.mjs` runs `swiftc -O native/read-text.swift -o resources/bin/read-text` only when the binary is missing or older than the source. `dev`, `build`, `build:mac`, and `test` run `node scripts/build-native.mjs` first.

- [ ] **Step 1: Write the failing tests** with a fake `RunHelper`:
  - `returns the helper's text`: the fake gives code 0 and `{"text":"Hello\nWorld"}`. Expect `'Hello\nWorld'`, plus the args `[absolutePath]` and the timeout `45000`.
  - `an unreadable image is null`: code 2. Expect `null`.
  - `other exits throw`: code 1. Expect a rejection.
  - `a timeout throws`: the fake rejects. Expect a rejection.
  - `step: stores the screenshot's text`, `step: uses the thumbnail when there is no screenshot`, `step: no image is done and reads nothing`, `step: unreadable is empty`, and `step: no text is done and stores nothing`.
  - `the real helper reads text`. Wrap it in `test.skipIf(!existsSync('resources/bin/read-text'))`. It runs the real binary on `docs/design-references/raycast-launcher.png` and expects the result to contain `Search for apps and commands`.
- [ ] **Step 2: Run** `pnpm test -- src/main/vision`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the Swift helper, the build script, `readText.ts`, and the script changes.
- [ ] **Step 4: Run** `pnpm test`. The build script compiles the helper first, so the real-helper test runs too. Expected: all pass. Then run `./resources/bin/read-text /nonexistent.png; echo $?`. Expected: `2`.
- [ ] **Step 5: Commit** `feat: read text from screenshots and thumbnails with Apple Vision`

---

### Task 4: Apple model client

**Files:**
- Create: `src/main/ai/appleModel.ts`
- Test: `src/main/ai/appleModel.test.ts`

**Interfaces:**
- Produces:
  - `interface ChatRequest { messages: { role: 'system' | 'user'; content: string }[]; schema: object }`
  - `type Chat = (request: ChatRequest) => Promise<string>`. It resolves with the reply's `content`.
  - `class ModelRefusedError extends Error`
  - `type Launch = (socketPath: string) => { exited: Promise<void>; kill(): void }`. The default spawns `/usr/bin/fm serve --socket <socketPath>` with `stdio: 'ignore'`.
  - `createAppleModel(deps: { socketPath: string; launch?: Launch; startTimeoutMs?: number }): { chat: Chat; stop(): void }`. `startTimeoutMs` defaults to 10,000.

Behavior:
- The first `chat`, and the first after the server exits, deletes any file at `socketPath`, launches, then polls `GET /health` every 100 ms. If nothing answers within `startTimeoutMs`, it kills the process and throws `Apple model did not start`. Concurrent calls share one start.
- If `/health` reports `models[0].available === false`, it throws `Apple model unavailable` and leaves the server running.
- It sends `POST /v1/chat/completions` with `{ model: 'system', stream: false, messages, response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } } }` and a 30 s timeout. It uses `node:http` with `socketPath`, because global `fetch` can't reach a Unix socket.
- A 500 whose `error.message` matches `/guardrail/i` throws `ModelRefusedError`. Any other non-200 throws `Apple model HTTP <status>`.
- `stop()` kills the server.

- [ ] **Step 1: Write the failing tests.** Use a fake `fm`: a `node:http` server that listens on a temp socket when `launch` is called and answers `/health` and `/v1/chat/completions` from per-test handlers.
  - `starts the server once and reuses it`: two `chat` calls give one launch, and both return the handler's `content`. Also assert that the request body has `stream: false` and `model: 'system'`.
  - `starts again after the server exits`
  - `removes a stale socket file before starting`: write a plain file at `socketPath` first.
  - `a guardrail answer throws ModelRefusedError`
  - `an unavailable model throws`
  - `a server that never answers throws after the start timeout`: the launch never listens, and `startTimeoutMs` is 300.
- [ ] **Step 2: Run** `pnpm test -- src/main/ai`. Expected: FAIL.
- [ ] **Step 3: Implement** `appleModel.ts`.
- [ ] **Step 4: Run** `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: Apple on-device model client over fm serve`

---

### Task 5: Summaries and tags

**Files:**
- Create: `src/main/ai/understand.ts`
- Test: `src/main/ai/understand.test.ts`

**Interfaces:**
- Consumes: `Chat`, `ChatRequest`, `ModelRefusedError` (Task 4). `Save` fields (Task 1).
- Produces:
  - `buildRequest(save: Save): ChatRequest | null`. It returns `null` when the note, title, author, caption, extracted text, and image description are all blank.
  - `parseAnswer(content: string): { summary: string | null; tags: string[] }`. It throws on invalid JSON or a wrong shape.
  - `createUnderstandStep(deps: { chat: Chat; saves: SavesRepo }): Step`. With no request, it returns `empty`. After a `ModelRefusedError`, it returns `empty`. If the parsed answer has no summary and no tags, it returns `empty`. Otherwise it stores what it got and returns `done`. Other errors propagate.

The system message, verbatim:

```
You describe one item a person saved to their personal library. Write a one-sentence summary of what the item is about, under 25 words, and up to six short lowercase tags for its topic, type, and key subjects. Use only the information given. If it is too thin to tell what the item is about, return an empty summary and no tags.
```

The user message has one line per non-blank field, in this order and with these caps: `Platform: <PLATFORM_LABEL>`, `Note:` 800, `Title:` 300, `Author:` 100, `Caption:` 1,500, `Text in the image:` 2,000, `Image description:` 800. The schema is `{ summary: string, tags: string[] (maxItems 6) }`, both required, with `additionalProperties: false`. Answer cleaning: collapse whitespace in the summary and cut it to 300 characters, with blank becoming `null`. For tags: trim, strip a leading `#`, lowercase, cut to 30 characters, drop blanks and duplicates, and keep the first 6.

- [ ] **Step 1: Write the failing tests:**
  - `builds the request from the save's fields`: assert the exact user message for a save with a note, a title, and a caption, and that blank fields are left out.
  - `caps every field`: a 50,000-character caption and the same for extracted text. Expect the user message to be under 5,600 characters.
  - `no text gives no request`
  - `cleans the model's answer`: `{"summary":"  A  quick pasta. ","tags":["#Pasta","pasta","Weeknight Dinner","", "a","b","c","d","e"]}` gives `{ summary: 'A quick pasta.', tags: ['pasta','weeknight dinner','a','b','c','d'] }`.
  - `invalid json throws`
  - `step: stores summary and tags`, `step: a refusal is empty`, `step: an empty answer is empty`, `step: a chat failure propagates`.
- [ ] **Step 2: Run** `pnpm test -- src/main/ai/understand`. Expected: FAIL.
- [ ] **Step 3: Implement** `understand.ts`. Move `PLATFORM_LABELS` from `src/renderer/src/lib/format.ts` to `src/shared/platforms.ts` and import it from both sides.
- [ ] **Step 4: Run** `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: summaries and tags from Apple's on-device model`

---

### Task 6: Run the new steps for every save

**Files:**
- Modify: `src/main/jobs/queue.ts`, `src/main/db/database.ts`, `src/main/index.ts`, `src/renderer/src/SaveCard.tsx`
- Test: `src/main/jobs/queue.test.ts`, `src/main/db/database.test.ts`

**Interfaces:**
- Consumes: `createReadTextStep` (Task 3), `createAppleModel` (Task 4), `createUnderstandStep` (Task 5).
- Produces:
  - `type StepName = 'extract' | 'read_text' | 'understand'` and `STEP_ORDER = ['extract', 'read_text', 'understand']`.
  - The queue: when a job ends `failed`, it inserts the next step, as it does for `done` and `empty`.
  - Migration 3: `UPDATE saves SET status = 'processing' WHERE summary IS NULL;`
  - In `index.ts`: the helper path comes from `import readTextHelper from '../../resources/bin/read-text?asset&asarUnpack'`, and the model from `createAppleModel({ socketPath: join(mediaRoot, 'fm.sock') })`. `model.stop()` runs on `will-quit`.
  - In `SaveCard`: `known = save.title ?? save.caption ?? save.summary`.

- [ ] **Step 1: Write the failing tests:**
  - `runs every step in order`: all three fake steps resolve `done`. After three `runDue()` calls, the calls are in order and the save is `ready`.
  - `a failed step still queues the next step`: `extract` throws 4 times. Then `read_text` and `understand` run, and the save ends `partial`.
  - `migration 3 marks unsummarized saves processing`: open a version-2 database with one `ready` save and one that has a summary. Only the first becomes `processing`.

  Update the existing queue tests to pass all three steps.
- [ ] **Step 2: Run** `pnpm test -- src/main/jobs src/main/db`. Expected: FAIL.
- [ ] **Step 3: Implement** the queue change, the migration, the wiring, and the card fallback.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm test`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: read text and summarize every save in the background`

---

### Task 7: Check it in the running app

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1:** Run `pnpm dev`. Save a YouTube link and paste a screenshot of a post with visible text. Within 30 s, the dev database (`~/Library/Application Support/save-and-plan-dev/library.db`) shows `extracted_text` for the screenshot, and `summary` and `tags` for both. The screenshot's card shows the summary as its title.
- [ ] **Step 2:** Turn Apple Intelligence off in System Settings and save a link. It ends partial once retries run out, with its title and thumbnail kept. Turn it back on, press Retry, and the summary fills in.
- [ ] **Step 3:** Tick the Phase 3 roadmap items this plan covers. Under "Work", record the transcript decision: summaries use the title, channel, and description. Leave the Gemini items open.
- [ ] **Step 4: Commit** `docs: Phase 3 local AI checked`

---

## Gated on gate B

Start Task 8 only when the owner has a Gemini API key. Start Tasks 9 and 10 only if Task 8 passes. If it fails, stop and agree on another provider with the owner, as the roadmap says.

### Task 8: Gate B probe

**Files:**
- Create: `scripts/gate-b.mjs`
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1:** Write `scripts/gate-b.mjs`. It reads `GEMINI_API_KEY` from the environment, never from a file. It sends the key only in the `x-goog-api-key` header and never prints it. It runs:
  - `GET https://generativelanguage.googleapis.com/v1beta/models`, printing the models whose methods include `embedContent` or `generateContent`.
  - One `embedContent` call on the text `captions that follow the speaker`, printing the vector length and timing.
  - One `generateContent` call describing `docs/design-references/things3-quick-entry.jpg` sent as inline JPEG data, printing the text and timing.
- [ ] **Step 2:** The owner runs `GEMINI_API_KEY=… node scripts/gate-b.mjs`. Pass: both calls succeed. Record the date, the chosen embedding and image models, and the free-tier limits from Google's pricing page in the roadmap as "Gate B result".
- [ ] **Step 3: Commit** `docs: gate B result`

### Task 9: Gemini key and the Settings window

**Files:**
- Create: `src/main/ai/keyStore.ts`, `src/main/windows/settingsWindow.ts`, `src/renderer/src/SettingsView.tsx`
- Modify: `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/renderer/src/MainView.tsx` (the sidebar's Settings row)
- Test: `src/main/ai/keyStore.test.ts`

**Interfaces:**
- Produces:
  - `interface Encryption { available(): boolean; encrypt(text: string): Buffer; decrypt(bytes: Buffer): string }`, wired to `safeStorage` in `index.ts`.
  - `createKeyStore(deps: { settings: SettingsStore; encryption: Encryption }): KeyStore`, with `get(): string | null`, `set(key: string): void` (it trims, and it also clears the rejected flag), `clear(): void`, `markRejected(): void`, and `state(): { set: boolean; rejected: boolean }`. It stores base64 ciphertext under `gemini.key` and the flag under `gemini.keyRejected`. When `available()` is false, `set` throws `Keychain encryption unavailable`.
  - IPC: `settings.geminiKeyState(): GeminiKeyState`, `settings.setGeminiKey(key: string): GeminiKeyState`, and `settings.clearGeminiKey(): GeminiKeyState`. No call returns the key.
  - Settings window: 620 × 320 with one toolbar tab, AI (`sparkle`). It has a 200 px label column and the row "Gemini API key" with a password field, Save, and Remove. The status line reads "Not set. Image descriptions are skipped.", "Saved.", or "Gemini didn't accept this key. Check it and save it again."
- [ ] **Step 1: Write the failing tests:**
  - `stores the key encrypted`: use a fake encryption that reverses the string. Expect the raw `settings` value not to contain the key, and `get()` to return the key.
  - `set clears the rejected flag`
  - `clear removes the key`
  - `set throws when encryption is unavailable`
- [ ] **Step 2: Run** `pnpm test -- src/main/ai/keyStore`. Expected: FAIL.
- [ ] **Step 3: Implement** the store, the IPC, and the window. The sidebar's Settings row opens the window.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm test`. Then enter a fake key in the running app, and check that `rg -a "<fake key>" ~/Library/Application\ Support/save-and-plan-dev` finds nothing.
- [ ] **Step 5: Commit** `feat: Gemini key in the Keychain-backed store and the Settings window`

### Task 10: Describe images with Gemini

**Files:**
- Create: `src/main/ai/gemini.ts`, `src/main/ai/describe.ts`
- Modify: `src/main/jobs/queue.ts`, `src/main/index.ts`
- Test: `src/main/ai/gemini.test.ts`, `src/main/ai/describe.test.ts`

**Interfaces:**
- Consumes: `KeyStore` (Task 9), and the image model named in the gate B result (Task 8) as `GEMINI_IMAGE_MODEL`.
- Produces:
  - `describeImage(deps: { key: string; model: string; image: { bytes: Uint8Array; mimeType: string }; fetch: Fetcher }): Promise<string | null>`. It calls `POST v1beta/models/<model>:generateContent` with the key in `x-goog-api-key`, a 30 s timeout, and the prompt below. It returns the trimmed text, or `null` when the answer has no text (a safety block). It throws `GeminiKeyRejected` on a 400 whose body says `API_KEY_INVALID`, or on a 401 or 403. It throws `Gemini HTTP <status>` on any other non-200.
  - `type PrepareImage = (absolutePath: string) => { bytes: Uint8Array; mimeType: 'image/jpeg' } | null`. In `index.ts` this uses `nativeImage`: it shrinks the image to at most 1,024 px on the long side and encodes it as JPEG quality 80. It returns `null` for an empty image.
  - `createDescribeStep(deps: { keys: KeyStore; prepare: PrepareImage; fetch: Fetcher; saves: SavesRepo; mediaRoot: string }): Step`. It picks the image the way `read_text` does. With no image, it returns `done`. With no key, an image that won't prepare, or a `null` answer, it returns `empty`. On `GeminiKeyRejected` it calls `keys.markRejected()` and returns `empty`. Otherwise it stores `imageDescription`, cut to 1,000 characters, and returns `done`.
  - `STEP_ORDER = ['extract', 'read_text', 'describe', 'understand']`.

The prompt, verbatim:

```
Describe this saved image in two sentences for a personal search index: what it shows and what it is about. Name any products, tools, dishes, places, or people that are clearly identifiable.
```

- [ ] **Step 1: Write the failing tests** with a fake fetch:
  - `sends the image and returns the text`: assert the URL, the header, `inline_data.mime_type`, and the base64 data.
  - `a blocked answer is null`
  - `a rejected key throws GeminiKeyRejected`
  - `a 429 throws`
  - `step: no key is empty and makes no request`
  - `step: a rejected key marks the store and is empty`
  - `step: stores the description`
- [ ] **Step 2: Run** `pnpm test -- src/main/ai`. Expected: FAIL.
- [ ] **Step 3: Implement**, then update the queue order and the queue test that lists every step.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm test`. Then check in the app:
  - A pasted screenshot gets a description that names what the post is about.
  - With the key removed, a new save ends partial.
  - After adding the key back and pressing Retry, the description fills in.
- [ ] **Step 5:** Tick the remaining Phase 3 roadmap items. Then commit `feat: Gemini image descriptions`.
