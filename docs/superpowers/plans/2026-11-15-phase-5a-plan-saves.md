# Phase 5a: Plan saves across days. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** You select saves in the library, press Plan…, pick a name and dates, and get a day-by-day plan. A Today screen lists today's items with checkboxes. Anything left unchecked moves to the next day by itself.

**Architecture:** Two new tables hold plans and their items. Spreading is a pure function in `src/shared`, so the New Plan sheet's preview and the main process compute the same days. The main process owns roll-forward and runs it before every plan read, so no timer can miss a day. The renderer asks for one `TodayView` and reloads it on the existing changed event, on window focus, and when the local date changes.

**Tech Stack:** Electron, electron-vite, React, TypeScript, better-sqlite3, Vitest. No new dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-16 to FR-18, FR-21, FR-22, FR-27, "Plan a week", "Planner spreading", the data model, and the 2026-11-15 decision "The app leads with saving") and [`docs/design-system.md`](../../design-system.md) (sidebar footer, Home's Today bar, Today, card selected state, Today row, Checkbox, Budget bar, floating selection bar, New Plan sheet, section 9 copy). Roadmap: "Phase 5" in [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md).

**Not in 5a:** the week view, dragging and reordering (FR-19), and the "Not planned yet" shelf go to Phase 5b. "Arrange with AI" is Phase 7. Reminders are Phase 6.

## Global constraints

- Everything in the earlier plans' Global Constraints still holds.
- No network calls. Planning runs on the local database.
- Days are local calendar dates stored as `YYYY-MM-DD`. Never derive a day from `toISOString()`, which is UTC.
- A save with unknown length counts as 15 minutes, shown as "about 15 min".
- Copy, exactly: "Plan these", "Plan…", "Deselect", "3 selected", "New Plan", "Create Plan", "Cancel", "day 3 of 7", "30 of 45 min", "15 min left today", "done for today", "from Fri", "Tomorrow", "Today". No "overdue", nothing red.
- The roadmap's "today's plan strip above the library" is replaced by the design doc's 2026-11-15 decision. Today is its own screen. Home has a 46 px Today bar along the bottom.

## Decisions this plan adds to the design

- **Selecting saves.** Hovering a card shows a 22 px check circle in its top-left corner. Clicking the circle, or Cmd-clicking the card, toggles selection. While anything is selected, a plain click on a card toggles it too, as in Photos. Escape or Deselect clears the selection. Creating a plan clears it.
- **Spreading by count.** Item `i` of `N` goes on day `floor(i × D / N)` of `D` days. Seven items over seven days gives one a day. Fewer items than days leaves gaps between them. Day sizes never differ by more than one.
- **Spreading by time.** Days fill in selection order. The next item moves to the following day when it would push the day past the budget. An item longer than the budget gets a day to itself. Items that don't fit before the end date keep going on the days after it, and the plan's end date moves to the last used day. The sheet's preview says "Runs 2 days past your end date" when that happens.
- **Minutes.** `durationSeconds / 60` rounded, at least 1, the same as the card's length badge, when the length is known, otherwise 15.
- **Roll-forward.** Before any plan read, every unchecked item on a past day moves to today. It goes after today's items, keeping its order. `rolled_from` keeps the first day it was planned for, and the row shows "from Fri". A plan whose end date has passed still shows its moved items. This counts as "a new day after the plan's end" (FR-21).
- **Done.** Checking an item sets the item done. A save counts as done when any of its plan items is done. The library's Done filter and `Save.done` follow that rule. Unchecking undoes it.
- **Planned.** A save is planned when it is in any plan. The status menu gains "Planned" and "Not planned".
- **Several plans.** Today shows one block per plan that has items today, in plan creation order. Each block has its own budget bar. With no budget set, the bar label reads "2 of 3 done" and fills by count.
- **Running plan.** A plan runs from its start date until all its items are done. The sidebar footer lists running plans under Today. In 5a, a plan row opens Today. In 5b it opens the week view.
- **No plan running.** Today's screen and Home's Today bar show "Nothing planned" and a "Plan these" button. The button opens All saves filtered to Not planned.
- **One changed event.** Plan writes send the existing `saves:changed` event, since they change `Save.done` and `Save.planned` too. The window reloads saves and Today together.
- **The New Plan sheet.** Name defaults to "Plan", starts today, and ends 6 days later. The "Per day" segmented control offers "Spread evenly" and "Minutes per day", with 45 as the default. Limits are 1 to 100 characters for the name, 1 to 60 days, and 5 to 600 minutes. Invalid fields disable Create Plan, and the field gets a one-line message under it.

## Review focus

1. **Local dates near midnight and across a time change:** at 23:30 local time, today is still today. `addDays('2026-03-07', 1)` is `'2026-03-08'` in any zone. Test in Task 1 (`days are local and survive a clock change`).
2. **The app stays closed for several days:** one read moves every unchecked item to today once, in its original order, with `rolled_from` set to its first day. A second read changes nothing. Test in Task 2 (`roll-forward moves past items to today once`).
3. **A save in a plan is deleted:** its items disappear, and the plan still loads (FR-27). Test in Task 2 (`deleting a save removes it from every plan`).
4. **A video longer than the daily budget:** it sits alone on its day, and nothing else joins it. Test in Task 1 (`a long video gets its own day`).
5. **The same save picked twice, or a save that no longer exists:** the plan holds it once, and unknown IDs are rejected. Test in Task 2 (`create ignores repeats and rejects unknown saves`).

---

## File structure

```
src/shared/days.ts                  localDay, addDays, daysBetween, weekdayShort
src/shared/spread.ts                itemMinutes, spreadByCount, spreadByTime
src/shared/types.ts                 Save.planned, Plan, TodayItem, TodayPlan, TodayView, CreatePlanInput/Result
src/main/db/database.ts             migration 6: plans, plan_items
src/main/db/plans.ts                createPlansRepo: create, setDone, rollForward, today
src/main/db/saves.ts                done and planned come from plan items
src/shared/api.ts, src/preload/index.ts, src/main/ipc.ts, src/main/index.ts   plans.*
src/renderer/src/lib/library.ts     'planned' | 'not_planned' filters
src/renderer/src/lib/selection.ts   toggle, cardClick
src/renderer/src/SelectionBar.tsx   floating bar
src/renderer/src/NewPlanSheet.tsx   form, preview, create
src/renderer/src/TodayView.tsx      Today screen, Checkbox, BudgetBar
src/renderer/src/lib/planCopy.ts    minutes, progress and day labels
src/renderer/src/MainView.tsx, SaveCard.tsx, HomeView.tsx, library.css, Icon.tsx
```

---

### Task 1: Days and spreading

**Files:**
- Create: `src/shared/days.ts`, `src/shared/spread.ts`
- Test: `src/shared/days.test.ts`, `src/shared/spread.test.ts`

**Interfaces:**
- Produces:
  - `localDay(date: Date): string` returns the local `YYYY-MM-DD`.
  - `addDays(day: string, n: number): string`
  - `daysBetween(from: string, to: string): number`. It returns 6 for a 7-day range.
  - `weekdayShort(day: string): string`, for example `'Fri'`.
  - `itemMinutes(durationSeconds: number | null): { minutes: number; guessed: boolean }`
  - `spreadByCount(count: number, days: number): number[]`. Each entry is the day index for the item at that position.
  - `spreadByTime(minutes: number[], days: number, budget: number): number[]`. Indexes can be `>= days` on overflow.

Do day arithmetic on `new Date(y, m - 1, d)` with local getters. That makes it independent of daylight saving changes.

- [ ] **Step 1: Write the failing tests.**
  - `days are local and survive a clock change`. `localDay(new Date(2026, 10, 15, 23, 30))` is `'2026-11-15'`. `addDays('2026-03-07', 1)` is `'2026-03-08'`. `addDays('2026-11-01', -1)` is `'2026-10-31'`. `daysBetween('2026-11-15', '2026-11-21')` is `6`. `weekdayShort('2026-11-20')` is `'Fri'`.
  - `seven over seven is one a day`. `spreadByCount(7, 7)` is `[0,1,2,3,4,5,6]`.
  - `count spreading keeps order and stays even`. `spreadByCount(10, 7)` never decreases, and its day sizes differ by at most 1. `spreadByCount(3, 7)` is `[0,2,4]`.
  - `time spreading never passes the budget`. Six videos of `[20,20,30,10,40,15]` with a budget of 45 give `[0,0,1,1,2,3]`.
  - `a long video gets its own day`. `spreadByTime([20,90,10], 7, 45)` is `[0,1,2]`.
  - `time spreading runs past the end when needed`. `spreadByTime([40,40,40], 2, 45)` is `[0,1,2]`.
  - `unknown length counts as 15`. `itemMinutes(null)` is `{minutes:15, guessed:true}`, and `itemMinutes(61)` is `{minutes:2, guessed:false}`.
- [ ] **Step 2: Run** `pnpm exec vitest run src/shared`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run** `pnpm exec vitest run src/shared`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: spread saves across days`

---

### Task 2: Plans in the database

**Files:**
- Create: `src/main/db/plans.ts`
- Modify: `src/main/db/database.ts`, `src/main/db/saves.ts`, `src/shared/types.ts`
- Test: `src/main/db/plans.test.ts`, `src/main/db/database.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - Migration 6:

```sql
CREATE TABLE plans (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, start_day TEXT NOT NULL, end_day TEXT NOT NULL,
  daily_minutes INTEGER, reminder_time TEXT NOT NULL DEFAULT '09:00',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE plan_items (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
  day TEXT NOT NULL, position INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0, done_at TEXT, rolled_from TEXT,
  UNIQUE (plan_id, save_id)
);
CREATE INDEX plan_items_day ON plan_items(day);
CREATE INDEX plan_items_save ON plan_items(save_id);
```

  - Types in `src/shared/types.ts`:
    - `Save.planned: boolean`
    - `Plan { id; name; startDay; endDay; dailyMinutes: number | null; createdAt }`
    - `TodayItem { id; save: Save; done: boolean; minutes: number; guessed: boolean; rolledFrom: string | null }`
    - `TodayPlan { plan: Plan; dayNumber: number; dayCount: number; items: TodayItem[] }`. `dayCount` counts from the start day through the later of the end day and today, so a plan running past its end never reads "day 9 of 7".
    - `TodayView { day: string; plans: TodayPlan[]; tomorrow: TodayItem[]; running: { plan: Plan; left: number }[] }`
    - `CreatePlanInput { name: string; startDay: string; endDay: string; dailyMinutes: number | null; saveIds: string[] }`
    - `CreatePlanResult = { ok: true; plan: Plan } | { ok: false; error: 'invalid' | 'failed' }`
  - `createPlansRepo(db, saves: SavesRepo, now = () => new Date()): PlansRepo`, with:
    - `create(input: CreatePlanInput): CreatePlanResult`
    - `setDone(itemId: string, done: boolean): void`
    - `rollForward(today: string): void`
    - `today(today: string): TodayView`, which calls `rollForward` first.
  - In `saves.ts`, the list and get queries compute `done` as `EXISTS (SELECT 1 FROM plan_items WHERE save_id = saves.id AND done = 1)`. They compute `planned` as `EXISTS (... plan_items WHERE save_id = saves.id)`. The `saves.done` column stays, unused, and its migration is untouched.

`create` checks the limits from "Decisions" and removes repeated IDs, keeping the first. It rejects an ID that isn't a save with `invalid`. Days come from `spreadByCount`, or from `spreadByTime` when `dailyMinutes` is set. It stores `end_day` as the later of `endDay` and the last used day. Positions count from 0 within each day. Everything runs in one transaction.

- [ ] **Step 1: Write the failing tests** in `plans.test.ts`. Use a temp database and saves created through `SavesRepo`.
  - `create spreads saves and keeps their order`. Seven saves over seven days put one save on each day, in order, at position 0.
  - `create uses minutes when a budget is set`. Durations of 20, 20 and 30 min with a budget of 45 land on days 0, 0 and 1. Three 40-minute videos from the 15th to the 16th with a budget of 45 store `endDay` as `'2026-11-17'`.
  - `create ignores repeats and rejects unknown saves`. `['a','a','b']` gives 2 items. `['a','zzz']` gives `{ok:false,error:'invalid'}` and writes no plan.
  - `create rejects bad input`. Each of these returns `invalid`: an empty name, a 101-character name, an end before the start, a 61-day range, 4 minutes, and an empty `saveIds`.
  - `a save can be in two plans`. After two plans, both list the save, and `saves.get(id).planned` is true.
  - `roll-forward moves past items to today once`. Items sit on the 12th and 13th, today is the 15th, and the 15th already has one item. After `today('2026-11-15')`, the 15th lists the existing item, then the item from the 12th, then the one from the 13th. Their `rolledFrom` values are `'2026-11-12'` and `'2026-11-13'`. A second call changes nothing, and done items stay on their own days. A later roll of the same item keeps the first `rolled_from`.
  - `checking an item marks the save done`. After `setDone(id, true)`, `saves.get(...).done` is true. After `setDone(id, false)`, it is false.
  - `deleting a save removes it from every plan`. Delete the save with raw SQL. `today()` then still loads, without the item.
  - `today groups by plan and lists tomorrow`. Two plans each have an item today, and one has an item tomorrow. The result has `plans.length === 2` in creation order, `dayNumber` is 1-based, and `tomorrow` holds 1 item. `running` lists both plans with their unchecked counts.
- [ ] **Step 2: Add** to `database.test.ts`: `migration 6 adds plans`. A plan item for a save is deleted along with the save.
- [ ] **Step 3: Run** `pnpm exec vitest run src/main/db`. Expected: FAIL.
- [ ] **Step 4: Implement** the migration, the repo, and the `saves.ts` query change. Then update the test fixtures that build a `Save` to include `planned: false`.
- [ ] **Step 5: Run** `pnpm run typecheck && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 6: Commit** `feat: plans and plan items in the database`

---

### Task 3: Plans over IPC

**Files:**
- Modify: `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces `Api.plans`:
  - `today(): Promise<TodayView>`. Main passes `localDay(new Date())`.
  - `create(input: CreatePlanInput): Promise<CreatePlanResult>`
  - `setDone(itemId: string, done: boolean): Promise<void>`
  - The channels are `plans:today`, `plans:create`, and `plans:setDone`. `create` and `setDone` send `saves:changed` after writing. The handlers coerce input as the save handlers do. `create` with a non-array `saveIds`, or more than 500 IDs, returns `invalid`.

- [ ] **Step 1: Implement** the wiring.
- [ ] **Step 2: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `feat: plans over IPC`

---

### Task 4: Select saves in the library

**Files:**
- Create: `src/renderer/src/lib/selection.ts`, `src/renderer/src/SelectionBar.tsx`
- Modify: `src/renderer/src/SaveCard.tsx`, `src/renderer/src/MainView.tsx`, `src/renderer/src/lib/library.ts`, `src/renderer/src/LibraryToolbar.tsx`, `src/renderer/src/library.css`
- Test: `src/renderer/src/lib/selection.test.ts`, `src/renderer/src/lib/library.test.ts`

**Interfaces:**
- Produces:
  - `StatusFilter` gains `'planned' | 'not_planned'`. The menu labels are "Planned" and "Not planned", listed after "Done".
  - `toggle(selected: string[], id: string): string[]`. It keeps selection order, which becomes plan order.
  - `cardClick(selected: string[], id: string, metaKey: boolean): { selected: string[] } | { open: true }`. It opens the card only when nothing is selected and Cmd isn't held.
  - `SaveCard` gains props `selected?: boolean` and `onToggleSelect?(): void`. The check circle is a `<button aria-label="Select">`, shown on hover and focus, and always while selected. The selected look follows the design system: a 2.5 px `accent` outline and the `accent` disc.
  - `SelectionBar({ count, minutes, guessed, onDeselect, onPlan })`. It reads "3 selected", then "about 45 min" when any length is a guess, otherwise "45 min". Then come Deselect and "Plan…". It is shown only when `count > 0`.

- [ ] **Step 1: Write the failing tests.**
  - `toggle adds in order and removes`
  - `a plain click opens until something is selected`
  - `cmd-click selects even with nothing selected`
  - Add `planned and not planned filters` to `library.test.ts`.
- [ ] **Step 2: Run** `pnpm exec vitest run src/renderer`. Expected: FAIL.
- [ ] **Step 3: Implement.** `MainView` holds `selected: string[]` and clears it on Escape. The grid keeps 60 px of bottom padding while the bar shows. Clicking "Plan…" opens the sheet from Task 5. Until that task lands, it does nothing.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: select saves in the library`

---

### Task 5: New Plan sheet

**Files:**
- Create: `src/renderer/src/NewPlanSheet.tsx`, `src/renderer/src/lib/planCopy.ts`
- Modify: `src/renderer/src/MainView.tsx`, `src/renderer/src/library.css`
- Test: `src/renderer/src/lib/planCopy.test.ts`

**Interfaces:**
- Consumes: Task 1, `Api.plans.create`, and Task 4's selection.
- Produces:
  - `formatMinutes(minutes: number, guessed: boolean): string` gives "18 min" or "about 15 min".
  - `previewDays(saves: Save[], startDay: string, endDay: string, dailyMinutes: number | null): { day: string; saves: Save[]; minutes: number }[]`. It builds on Task 1's functions and includes overflow days.
  - `overflowNote(days: number): string | null` gives "Runs 1 day past your end date", "Runs 2 days past your end date", or null.
  - `NewPlanSheet({ saves, onClose, onCreated })` follows the design system's sheet. The title is "New Plan", with "3 saves selected" on the right. The rows are Name, Start, End (`<input type="date">`), and Per day (the segmented control, plus a minutes field when the budget is on). Next comes the preview card, then Cancel and Create Plan. Escape and Cancel close the sheet. A successful create closes it, clears the selection, and opens Today.

- [ ] **Step 1: Write the failing tests.**
  - `minutes read as the design copy says`
  - `preview matches the main process spread`. For the same inputs, `previewDays` puts each save on the same day as Task 1's functions.
  - `overflow is named`
- [ ] **Step 2: Run** `pnpm exec vitest run src/renderer`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: create a plan from selected saves`

---

### Task 6: Today screen, sidebar footer, and Home's Today bar

**Files:**
- Create: `src/renderer/src/TodayView.tsx`
- Modify: `src/renderer/src/MainView.tsx`, `src/renderer/src/HomeView.tsx`, `src/renderer/src/lib/planCopy.ts`, `src/renderer/src/Icon.tsx`, `src/renderer/src/library.css`
- Test: `src/renderer/src/lib/planCopy.test.ts`

**Interfaces:**
- Consumes: `Api.plans.today` and `Api.plans.setDone`.
- Produces:
  - `View` gains `{ kind: 'today' }`.
  - `progressLabel(plan: TodayPlan): { headline: string; detail: string }`. With a budget, the headline is "30 of 45 min" and the detail is "15 min left today". With no budget, the headline is "2 of 3 done" and the detail is "day 3 of 7". When everything is checked, the detail becomes "done for today".
  - `rolledTag(day: string | null): string | null` gives "from Fri".
  - `leftLabel(n: number): string` gives "1 left". When `n` is 0, it gives "done for today".
  - `TodayView({ today, onPlanThese })`. It is a 720 px column holding the date ("Sunday, November 15", 13 `label2`), the page title "Today", one block per plan (budget bar, then rows), and a "Tomorrow" section when tomorrow has items. With no plans today, it shows "Nothing planned" and a "Plan these" button.
  - Today rows and the checkbox follow the design system. A checked row stays in place.
  - The sidebar footer sits at the bottom, with a `line` above it. It holds a Today row with `checkmark.circle` and a `leftLabel` count, then one `calendar` row per running plan. Settings is left out until the Settings window exists.
  - Home's Today bar is 46 px with a `line` above. It reads "Today · 2 of 3 done · 15 min left", and clicking it opens Today. With nothing running, it reads "Nothing planned" with a "Plan these" button.
  - "Plan these" opens All saves with the status filter set to Not planned.
  - `MainView` loads `plans.today()` together with `saves.list()` on every changed event. It also reloads Today on window `focus`, and when `localDay(new Date())` changes, checked every 60 s.

- [ ] **Step 1: Write the failing tests** in `planCopy.test.ts`.
  - `progress reads as minutes with a budget`
  - `progress reads as a count without one`
  - `a finished day says done for today`
  - `rolled items name their first weekday`
- [ ] **Step 2: Run** `pnpm exec vitest run src/renderer`. Expected: FAIL.
- [ ] **Step 3: Implement.** The checkbox stroke draws over 180 ms. The budget bar fill uses `transform: scaleX()` over 250 ms, ease-out. Neither animates under `prefers-reduced-motion`.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: Today screen with checkboxes and roll-forward`

---

### Task 7: Check it in the running app

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1:** In `pnpm dev`:
  - Select 7 saves, plan them over 7 days, and see one per day in the preview and on Today.
  - Plan 6 YouTube videos with 45 minutes a day, and no day passes 45 except a single long video.
  - Check an item. It stays in place and struck through, and the library's Done filter shows that save.
  - Set the dev database's item day to yesterday with `sqlite3`, reload, and see it on Today with "from" and the weekday.
  - With no plan running, Home shows "Nothing planned" and "Plan these".
- [ ] **Step 2:** Tick the roadmap items this covers: the tables, create, spreading, mark done and roll-forward, several plans, and removing deleted saves. Note that the filters are now complete. Record the result, and note that the week view and drag wait for 5b.
- [ ] **Step 3: Commit** `docs: Phase 5a checked`
