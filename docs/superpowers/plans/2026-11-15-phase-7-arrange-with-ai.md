# Phase 7: Arrange plans with AI. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the week view you type how you want the plan, press Arrange, and the plan's unfinished items move to the days Gemini picks. Undo puts them back, and dragging still works.

**Architecture:** Main builds the request from the plan: each unfinished item gets a short key, and a JSON schema requires one day per key, limited to the plan's days from today on. `gemini-2.5-flash` answers. Main validates the answer, then `PlansRepo.arrange` applies it in one transaction or not at all. Main keeps the plan's previous placements for Undo and an `AbortController` for Stop. The week view's Arrange pill drives it over IPC.

**Tech Stack:** Electron, React, TypeScript, better-sqlite3, Vitest. No new dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-19, FR-20, the planner logic line, the arranging risk row) and [`docs/design-system.md`](../../design-system.md) (Arrange pill, AI glow, `sparkle` icon). Roadmap: "Phase 7" and both gate D results in [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md).

## Global constraints

- Everything in the earlier plans' Global Constraints still holds, including the Gemini key rules: the key never reaches the renderer, logs, or stored error text.
- Gemini receives only each item's key, title, note, and length in minutes, plus the instruction and the plan's days. No URLs, images, or save IDs.
- Model: `gemini-2.5-flash` (gate D, 5 of 5 shuffled). The free tier allows 5 text requests a minute and 20 a day, shared with image descriptions.
- An answer that fails validation changes nothing.
- The pill's copy: "Arrange with AI", "Arrange", "Stop", "Undo". The instruction field's placeholder is "Easy meals on weekdays, the long one on Sunday".

## Decisions this plan adds to the design

- Gemini replaces Apple's model for this feature. Gate D: Apple's model placed items by list position (0 of 5 shuffled). FR-20 and the decision log in `design.md` are updated in Task 6.
- What gets arranged: the plan's unfinished items. Done items stay where they are. The days offered run from the later of today and the plan's start through the plan's end day. Fewer than 2 items or fewer than 2 days is "nothing to arrange".
- An invalid answer leaves the plan unchanged with a message. The roadmap's work list says to fall back to the automatic spread, but its acceptance check says unchanged, and a re-spread would also wipe the person's own drags.
- Within a day, arranged items keep their current relative order. Done items on that day come first.
- Undo restores every item's day and position from just before the arrangement, including any drags made since. It lasts until the pill closes or the app quits.
- Limits: the instruction is 1 to 300 characters after trimming, and a plan can have at most 100 unfinished items to arrange.
- The card move animation (280 ms, staggered) is deferred to the polish pass, as Phase 4 did with search reordering. The glow on arranging columns ships now.

## Review focus

1. **The plan changes while Gemini thinks:** an item is checked off, dragged, or removed before the answer arrives. The answer must apply only if every item is still unfinished and still in the plan. Test in Task 3 (`refuses when an item was finished meanwhile`).
2. **An answer that misses an item, invents one, gives a non-string day, or picks a day outside the plan:** nothing changes. Tests in Task 2 (`parseArrangement` cases).
3. **Rate limit:** a 429 says "used up for now", not "couldn't reach". Test in Task 1 (`a 429 throws GeminiRateLimited`) and Task 4.
4. **Stop:** pressing Stop leaves the plan unchanged and shows no error. Test in Task 4 (`stop leaves the plan alone`).
5. **Instruction text with quotes, newlines, or 300 characters** goes to Gemini as text and never breaks the JSON. Test in Task 2 (`the instruction is sent as text`).

---

## File structure

```
src/main/ai/gemini.ts          generateJson, GeminiRateLimited, signal in geminiPost
src/main/ai/arrange.ts         arrangeable, buildArrangeRequest, parseArrangement, createArranger
src/main/db/plans.ts           PlansRepo.arrange, PlansRepo.placements
src/shared/types.ts            Placement, ArrangeError, ArrangeResult
src/shared/api.ts, src/preload/index.ts, src/main/ipc.ts, src/main/index.ts   plans.arrange, plans.stopArrange, plans.undoArrange
src/renderer/src/lib/arrange.ts      arrangeMessage, arrangingLabel
src/renderer/src/ArrangePill.tsx     the pill
src/renderer/src/WeekView.tsx, library.css   pill placement, column glow, shelf status
```

---

### Task 1: Gemini JSON answers

**Files:**
- Modify: `src/main/ai/gemini.ts`
- Test: `src/main/ai/gemini.test.ts`

**Interfaces:**
- Produces:
  - `class GeminiRateLimited extends Error`, message `'Gemini rate limit reached'`.
  - `geminiPost` gains `signal?: AbortSignal`, combined with its timeout through `AbortSignal.any`. A 429 throws `GeminiRateLimited`.
  - `GEMINI_ARRANGE_MODEL = 'gemini-2.5-flash'`.
  - `generateJson(deps: { key: string; model: string; system: string; user: string; schema: object; fetch: Fetcher; signal?: AbortSignal }): Promise<string | null>`. It sends `systemInstruction`, one user message, and `generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema }`, the shape `scripts/gate-d.mjs` proved. It returns the joined text, or null when there is none.

- [ ] **Step 1: Write the failing tests** in `gemini.test.ts`:
  - `a 429 throws GeminiRateLimited`
  - `generateJson sends the schema and returns the text`: assert the body's `generationConfig.responseJsonSchema` equals the schema, `systemInstruction.parts[0].text` equals `system`, and the return value is the reply's text.
  - `an aborted signal stops the request`: pass an already-aborted signal and a fetch that rejects when its signal is aborted. Expect the error to be thrown and the fetch's signal to be aborted.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/ai/gemini.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `describeImage` keeps working unchanged.
- [ ] **Step 4: Run** `pnpm exec vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: Gemini JSON answers and rate-limit errors`

---

### Task 2: The arrange request and its answer

**Files:**
- Create: `src/main/ai/arrange.ts`
- Test: `src/main/ai/arrange.test.ts`

**Interfaces:**
- Consumes: `PlanDays`, `TodayItem` from `@shared/types`; `saveName` from `@shared/names`; `itemMinutes` from `@shared/spread`; `addDays`, `weekdayShort` from `@shared/days`.
- Produces:
  - In `@shared/types`: `interface Placement { itemId: string; day: string }`.
  - `arrangeable(plan: PlanDays, today: string): { items: TodayItem[]; days: string[] }`. Items: every unfinished item, in day then position order. Days: each day from the later of `today` and `plan.plan.startDay` through `plan.plan.endDay`.
  - `interface ArrangeRequest { system: string; user: string; schema: object; keys: Map<string, string>; days: string[] }`. `keys` maps short keys `i1`, `i2`, … to item IDs.
  - `buildArrangeRequest(items: TodayItem[], days: string[], instruction: string): ArrangeRequest`. The schema is an object with one required string property per key, each an `enum` of `days`, and `additionalProperties: false`. The user text lists the instruction, then each day as `- 2026-11-16 (Monday)`, then each item as `- i1: <saveName>. Note: <note or "none">. Length: <n> minutes.`, with "Length: unknown." when `itemMinutes` guessed.
  - `parseArrangement(content: string, request: ArrangeRequest): Placement[] | null`. Null when the text isn't a JSON object, a key is missing or unknown, or a day isn't in `request.days`. Placements come out in the order of `request.keys`.
- [ ] **Step 1: Write the failing tests:**
  - `arrangeable skips done items and past days`: a plan from yesterday to 4 days out, one done item, two unfinished. Expect 2 items and days today through the end day.
  - `the schema requires a day for every item`: 3 items, 2 days. Expect `required` to be `['i1','i2','i3']`, and each property's `enum` to be the 2 days.
  - `the instruction is sent as text`: an instruction with `"`, a newline, and 300 characters appears unchanged in `user`, and `JSON.stringify` of the request doesn't throw.
  - `items carry title, note, and length only`: the user text contains the title and "Length: 12 minutes." for a 720-second video, and doesn't contain the save's URL or ID.
  - `parseArrangement accepts a full answer`
  - `parseArrangement refuses a missing or unknown key, a non-string day, a day outside the plan, and text that isn't JSON`: one assertion per case, each `toBeNull()`.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/ai/arrange.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The system text: `You arrange saved items into the days of a plan. Give every item exactly one day from the plan's days. Follow the user's instruction.`
- [ ] **Step 4: Run** `pnpm exec vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: build and check arrange requests`

---

### Task 3: Apply an arrangement to a plan

**Files:**
- Modify: `src/main/db/plans.ts`
- Test: `src/main/db/plans.test.ts`

**Interfaces:**
- Consumes: `Placement` (Task 2).
- Produces:
  - `PlansRepo.placements(planId: string): Placement[]`. Every unfinished item in day then position order. Undo snapshots this.
  - `PlansRepo.arrange(planId: string, placements: Placement[], today: string): boolean`. In one transaction: refuse (return false, change nothing) when any item is unknown, in another plan, done, or repeated, or when any day fails `placeable` or is after the plan's end day. Otherwise put each day's placed items, in the order given, after that day's done items, and renumber every day touched.
- [ ] **Step 1: Write the failing tests:**
  - `arrange moves items to the given days in order`
  - `arrange keeps done items first on their day`
  - `refuses when an item was finished meanwhile`: mark one item done, then arrange including it. Expect false and every position unchanged.
  - `refuses a past day, a day after the end, an item from another plan, and a repeated item`
  - `placements round-trips through arrange`: take `placements`, arrange something else, then arrange the snapshot. Expect `get` to match the original days and order.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/db/plans.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm exec vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: apply an arrangement to a plan`

---

### Task 4: The arranger and its IPC

**Files:**
- Modify: `src/main/ai/arrange.ts`, `src/shared/types.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`
- Test: `src/main/ai/arrange.test.ts`

**Interfaces:**
- Consumes: Tasks 1 to 3, `KeyStore`.
- Produces:
  - In `@shared/types`: `type ArrangeError = 'no_key' | 'key_rejected' | 'busy' | 'offline' | 'invalid' | 'nothing' | 'too_many' | 'stopped'` and `type ArrangeResult = { ok: true } | { ok: false; error: ArrangeError }`.
  - `createArranger(deps: { keys: KeyStore; fetch: Fetcher; plans: PlansRepo; today: () => string }): { arrange(planId: string, instruction: string): Promise<ArrangeResult>; stop(planId: string): void; undo(planId: string): boolean }`. Order of checks: instruction length (1 to 300 after trimming, else `invalid`), plan exists and `arrangeable` has at least 2 items and 2 days (else `nothing`), more than 100 items (`too_many`), key (`no_key`). Then snapshot `placements`, call `generateJson`, and map errors: `GeminiKeyRejected` marks the store and gives `key_rejected`, `GeminiRateLimited` gives `busy`, an aborted signal gives `stopped`, anything else `offline`. A null or unparsable answer, or `plans.arrange` returning false, gives `invalid`. On success it keeps the snapshot for `undo`. A second `arrange` for the same plan stops the first.
  - `undo(planId)` applies the snapshot with `plans.arrange`, forgets it, and returns the result. False when there's none.
  - `Api.plans.arrange(planId: string, instruction: string): Promise<ArrangeResult>`, `Api.plans.stopArrange(planId: string): void`, `Api.plans.undoArrange(planId: string): Promise<boolean>`, on channels `plans:arrange`, `plans:stopArrange`, `plans:undoArrange`. A successful arrange or undo sends `saves:changed`.
- [ ] **Step 1: Write the failing tests** with a real in-memory `PlansRepo` and a fake fetch:
  - `arranges the plan from Gemini's answer`
  - `no key is no_key and makes no request`
  - `a 429 is busy and changes nothing`
  - `an answer missing an item is invalid and changes nothing`
  - `stop leaves the plan alone`: the fetch waits on its signal. Call `stop`, expect `{ ok: false, error: 'stopped' }`, and the placements unchanged.
  - `undo puts every item back`
  - `a one-item plan is nothing to arrange`
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/ai/arrange.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, then wire the IPC. Each handler checks that `planId` is a string and `instruction` a string of at most 300 characters before calling the arranger.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: arrange a plan with Gemini over IPC`

---

### Task 5: The Arrange pill

**Files:**
- Create: `src/renderer/src/lib/arrange.ts`, `src/renderer/src/ArrangePill.tsx`
- Modify: `src/renderer/src/WeekView.tsx`, `src/renderer/src/library.css`
- Test: `src/renderer/src/lib/arrange.test.ts`

**Interfaces:**
- Consumes: `Api.plans.arrange`, `stopArrange`, `undoArrange` (Task 4).
- Produces:
  - `arrangeMessage(error: ArrangeError): string | null`. Exact copy:
    - `no_key`: "Add a Gemini key in Settings to arrange with AI."
    - `key_rejected`: "Gemini didn't accept the key. Check it in Settings."
    - `busy`: "Gemini's free limit is used up for now. Try again later."
    - `offline`: "Couldn't reach Gemini. The plan is unchanged."
    - `invalid`: "Gemini's answer didn't fit the plan. The plan is unchanged."
    - `nothing`: "Nothing to arrange. A plan needs 2 unfinished items and 2 days left."
    - `too_many`: "Arrange works on up to 100 unfinished items."
    - `stopped`: null
  - `arrangingLabel(days: string[]): string`. "Arranging Sunday to Wednesday", using full weekday names for the first and last day. One day reads "Arranging Sunday".
  - The pill follows the design system's Arrange pill. It is idle, open, running, or arranged. While running, the day columns from today to the end day get the AI glow and the shelf header shows `arrangingLabel`. The message shows under the field, and typing clears it.
- [ ] **Step 1: Write the failing tests:** `every error has its message`, `stopped has no message`, `arrangingLabel names the first and last day`, `arrangingLabel with one day`.
- [ ] **Step 2: Run** `pnpm exec vitest run src/renderer`. Expected: FAIL.
- [ ] **Step 3: Implement** the lib, the pill, and the wiring. Enter in the field arranges. Escape closes the pill, keeping the result.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: Arrange pill on the week view`

---

### Task 6: Check it in the running app

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`, `docs/design.md`

- [ ] **Step 1:** In `pnpm dev`, make a plan of at least 5 saves over a week, with one long video. Arrange with "short ones on weekdays, the long one on Sunday". The long video lands on Sunday. Drag one item to another day, and it moves. Press Undo, and the plan returns to its state before the arrangement.
- [ ] **Step 2:** Turn Wi-Fi off and arrange. The plan stays the same and "Couldn't reach Gemini" shows.
- [ ] **Step 3:** Update `design.md`: FR-20 and the "Arrange with AI" decision name Gemini 2.5 Flash, the risk row names Gemini, and question 3 is answered with both gate D results. Tick the Phase 7 roadmap items and record the result.
- [ ] **Step 4: Commit** `docs: Phase 7 accepted`
