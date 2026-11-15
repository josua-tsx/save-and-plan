# Phase 5b: Week view and dragging. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clicking a plan in the sidebar opens its week. The week has seven day columns of cards you can drag between days and reorder, and a "Not planned yet" shelf of saves in no plan. Dragging a save from the shelf onto a day adds it to the plan, and dragging a card back to the shelf removes it. Each card also has a menu with "Move to" and "Remove from plan".

**Architecture:** The main process gains four plan operations: get, move, add and remove. They keep positions numbered 0 to n−1 within each day and refuse past days. The renderer asks for the whole plan with `plans.get` and slices it into weeks with pure helpers in `lib/week.ts`. During a drag, the renderer shows an optimistic copy built by `applyMove`, sends one write on drop, and reloads on the existing `saves:changed` event. dnd-kit handles pointer and keyboard dragging. The card menu is a native Electron menu built and acted on in main.

**Tech Stack:** Electron, electron-vite, React 19, TypeScript, better-sqlite3, Vitest. New: `@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0, `@dnd-kit/utilities` (the version sortable depends on).

**Spec:** [`docs/design.md`](../../design.md) (FR-19, FR-21, FR-22, "Plan a week" step 4) and [`docs/design-system.md`](../../design-system.md) (Window, Week view, Week card, Budget bar's 3 px week variant, motion rows "Week day fill bar", "Card moves", "Week slide", "Drag", section 9 copy, section 10 gaps). References: "Week view" in [`docs/design-references.md`](../../design-references.md). Roadmap: "Phase 5" in [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md). Builds on [Phase 5a](2026-11-15-phase-5a-plan-saves.md).

**Not in 5b:** "Arrange with AI" and its pill are Phase 7. Reminders are Phase 6. Today's "Not planned yet" section, renaming and deleting plans wait for a later phase.

## Global constraints

- Everything in the 5a plan's Global Constraints still holds.
- Days are local `YYYY-MM-DD`. Use `src/shared/days.ts`, never `toISOString()`.
- No network calls.
- Copy, exactly: "Not planned yet", "Move to", "Remove from plan", "Previous week", "Next week", "Week 1 of 2", "Everything is planned", "15 / 45" in day headers with a budget, "30 min" without one, "about 15 min" for guessed lengths, "from Fri". No "overdue", nothing red.
- Week card titles use weight 600, per section 10.
- Under `prefers-reduced-motion`: no transforms, no slide, no lift scale. The lifted card still gets `shadow-lift`.

## Decisions this plan adds to the design

- **Weeks are plan-relative.** Week `w` shows days `start + 7w` to `start + 7w + 6`. The plan's last day is the latest of its end day, its last item's day, and today. "Week 1 of 2" counts weeks through that last day. The view opens on the week holding today, or on week 1 if the plan hasn't started.
- **Arrows.** "Previous week" is disabled on week 1. "Next week" is disabled on the last week. The seven columns always render, so the last week can show days past the end.
- **Dropping.** Cards can't be dropped on a day before today, and those columns are dimmed. Dropping past the end day moves the end day there. Dropping beyond `start + 59` is refused, the same 60-day limit as creation. Dropping in its own spot changes nothing.
- **Done items** stay where they are. Their cards can't be dragged and their menu offers nothing to move. Main refuses to move them.
- **The shelf** lists saves in no plan, newest first, in one horizontally scrolling row. A save dropped from the shelf onto a day joins the plan at that spot. A card dropped on the shelf leaves the plan and shows up on the shelf only if it's in no other plan. The shelf drops nothing on past days. When it's empty, it reads "Everything is planned".
- **A plan that loses all its items** drops out of the sidebar, as 5a's "running" rule says. Its row is gone until it gets items again.
- **The card menu** is native. Right-clicking a card or pressing its ⋯ button opens it. "Move to" lists every day from today to the plan's last day as "Sun, Nov 15" and greys out the card's current day. "Remove from plan" sits below a separator. Main applies the choice and sends `saves:changed`.
- **Day header.** It shows the day of the month (20 / 600), the short weekday, the total, and a 3 px bar. With a budget, the total is "15 / 45" and the bar fills by minutes over budget. Without one, the total is "30 min" and the bar fills by done items over all items. Today's bar is `accent`, and other days use `ring`.
- **Column width.** Seven 149 px columns don't fit the 1180 px minimum window next to the sidebar. Columns share the width equally with a 120 px minimum, and cards fill the column less 8 px insets.
- **dnd-kit.** Use `@dnd-kit/core` and `@dnd-kit/sortable`, not `@dnd-kit/react`, which is still 0.x. Use `PointerSensor` with a 4 px activation distance, so a click still opens the menu and buttons, and `KeyboardSensor` with `sortableKeyboardCoordinates`.

## Review focus

1. **Dropping a card back where it started, or at an index past the end:** nothing moves, and positions stay 0 to n−1. Test in Task 1 (`move to its own spot changes nothing`).
2. **The date changes while the week is open, or a drop lands on a day that is now past:** main refuses it, and the card returns to where it was after the reload. Test in Task 1 (`move and add refuse past days`).
3. **A `saves:changed` reload arrives mid-drag:** the dragged card stays under the pointer, and the drop still applies to the latest data. Test in Task 3 (`applyMove works on fresh data`).
4. **A plan whose items rolled far past its end:** the weeks reach today, and "Week 3 of 3" is never "Week 3 of 1". Test in Task 1 (`get reaches today and the last item`) and Task 3 (`week count covers the last day`).
5. **The same save dropped from the shelf twice, or a shelf save deleted meanwhile:** the second add is refused, and the plan holds it once. Test in Task 1 (`add refuses a save already in the plan or unknown`).

---

## File structure

```
src/shared/types.ts             PlanDay, PlanDays
src/main/db/plans.ts            get, move, add, remove
src/shared/api.ts, src/preload/index.ts, src/main/ipc.ts   plans.get/move/add/remove/itemMenu
src/main/planMenu.ts            native card menu
src/renderer/src/lib/week.ts    weekCount, initialWeek, weekDays, applyMove, applyAdd, applyRemove, dayFill
src/renderer/src/lib/planCopy.ts dayTotalLabel, weekLabel, menuDayLabel
src/renderer/src/WeekView.tsx   toolbar, headers, columns, shelf, drag
src/renderer/src/WeekCard.tsx   card, done look, ⋯ button
src/renderer/src/MainView.tsx, Icon.tsx, library.css
```

---

### Task 1: Move, add and remove in the database

**Files:**
- Modify: `src/main/db/plans.ts`, `src/shared/types.ts`
- Test: `src/main/db/plans.test.ts`

**Interfaces:**
- Consumes: 5a's `PlansRepo`, `TodayItem`, `toItem`, `rollForward`.
- Produces:
  - `PlanDay { day: string; items: TodayItem[] }`
  - `PlanDays { plan: Plan; days: PlanDay[] }`. `days` runs from the start day through the latest of the end day, the last item's day, and today, with empty days included.
  - `get(planId: string, today: string): PlanDays | null`. It rolls forward first.
  - `move(itemId: string, day: string, index: number, today: string): boolean`
  - `add(planId: string, saveId: string, day: string, index: number, today: string): boolean`
  - `remove(itemId: string): boolean`

Each write runs in one transaction. It renumbers the source and target days from 0 in their current order, with the item placed at `index` clamped to the day's length. `move` and `add` refuse a `day` that is not a valid day, is before `today`, is before the plan's start, or is more than 59 days after it. `move` refuses done items. When the target is past `end_day`, it sets `end_day` to the target and updates `updated_at`. Refusals return `false` and write nothing.

- [ ] **Step 1: Write the failing tests.**
  - `get lists every day of the plan`. A 7-day plan with 3 saves returns 7 days, with the items on days 0, 2 and 4.
  - `get reaches today and the last item`. A plan from the 10th to the 12th with the clock on the 15th has days through the 15th, and its rolled item sits on the 15th.
  - `move reorders within a day`. Three items on one day, then `move(c, sameDay, 0)`, gives the order c, a, b at positions 0, 1, 2.
  - `move between days renumbers both`. The source day closes its gap. The target day holds the item at the given index.
  - `move to its own spot changes nothing`. Moving to the same day and index, and moving to index 99 on its own day as the last item, leave every row the same.
  - `move and add refuse past days`. A day before today, a day before the start, `start + 60`, and `'2026-02-30'` all return false and change nothing.
  - `move past the end moves the end day`. Moving to `end + 2` returns true, and `get` shows `plan.endDay` as that day.
  - `move refuses done items`
  - `add puts a shelf save at the spot`. After `add(plan, s, day, 1)`, the save is second that day and `saves.get(s).planned` is true.
  - `add refuses a save already in the plan or unknown`
  - `remove takes the item out`. After `remove`, the item is gone, the day renumbers, and the save's `planned` is false if it's in no other plan.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/db/plans.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: move, add and remove plan items`

---

### Task 2: Plan operations over IPC, and the card menu

**Files:**
- Create: `src/main/planMenu.ts`
- Modify: `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`
- Test: `src/main/planMenu.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces `Api.plans`:
  - `get(planId: string): Promise<PlanDays | null>`
  - `move(itemId: string, day: string, index: number): Promise<boolean>`
  - `add(planId: string, saveId: string, day: string, index: number): Promise<boolean>`
  - `remove(itemId: string): Promise<boolean>`
  - `itemMenu(itemId: string): Promise<void>`. It pops the menu at the pointer in the main window and resolves when the menu closes.
  - The channels are `plans:get`, `plans:move`, `plans:add`, `plans:remove`, and `plans:itemMenu`. Main passes `localDay(new Date())` as today. Handlers coerce IDs and days with `String()`, and indexes with `Number.isInteger`, refusing anything else. A write that returns true sends `saves:changed`. One that returns false sends nothing.
  - `menuTemplate(days: PlanDays, itemId: string, today: string, act: { move(day: string): void; remove(): void }): MenuItemConstructorOptions[]`. It's a pure function so it can be tested without Electron. "Move to" is a submenu of days from today through the last day, labeled by `menuDayLabel`. The item's current day is disabled. For a done item, "Move to" is disabled. "Remove from plan" comes after a separator. Moving through the menu puts the item last on its new day.

- [ ] **Step 1: Write the failing tests** in `planMenu.test.ts`.
  - `move to lists today onward and greys the current day`
  - `a done item can't be moved`
  - `remove sits after a separator`
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/planMenu.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the menu and the wiring.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: plan item operations over IPC with a native card menu`

---

### Task 3: Week helpers and copy

**Files:**
- Create: `src/renderer/src/lib/week.ts`
- Modify: `src/renderer/src/lib/planCopy.ts`
- Test: `src/renderer/src/lib/week.test.ts`, `src/renderer/src/lib/planCopy.test.ts`

**Interfaces:**
- Consumes: `PlanDays`, `src/shared/days.ts`.
- Produces:
  - `weekCount(days: PlanDay[]): number`, which is `ceil(days.length / 7)`, at least 1.
  - `initialWeek(startDay: string, today: string, count: number): number`. It's 0-based, clamped to `0..count-1`, and 0 before the start.
  - `weekDays(days: PlanDay[], startDay: string, week: number): PlanDay[]`. It always returns 7 entries and fills days past the end with empty ones.
  - `applyMove(days: PlanDay[], itemId: string, toDay: string, index: number): PlanDay[]`. It adds the target day when it isn't in `days`. It returns the input unchanged when the item is missing.
  - `applyAdd(days: PlanDay[], item: TodayItem, toDay: string, index: number): PlanDay[]` and `applyRemove(days: PlanDay[], itemId: string): PlanDay[]`
  - `dayFill(day: PlanDay, budget: number | null): number`, from 0 to 1.
  - In `planCopy.ts`: `dayTotalLabel(day: PlanDay, budget: number | null): string` gives "15 / 45", "about 15 / 45", "30 min" or "about 30 min". `weekLabel(week: number, count: number): string` gives "Week 1 of 2". `menuDayLabel(day: string): string` gives "Sun, Nov 15".

- [ ] **Step 1: Write the failing tests.**
  - `week count covers the last day`. 7 days give 1, 8 give 2, and 0 give 1.
  - `the view opens on today's week`. With a start on the 1st, the 15th is week 2 (index 2). Before the start it's 0. Past the last week, it clamps.
  - `a week always has seven days`
  - `applyMove matches the database`. These are the same cases as Task 1's reorder, between days, and own spot tests, with the same resulting order.
  - `applyMove works on fresh data`. Applying a move to a newer `days` that gained an item elsewhere keeps that item.
  - `day fill uses minutes with a budget and done items without`
  - `day totals read as the design copy says`
- [ ] **Step 2: Run** `pnpm exec vitest run src/renderer/src/lib`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm exec vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: week helpers and copy`

---

### Task 4: Week view screen

**Files:**
- Create: `src/renderer/src/WeekView.tsx`, `src/renderer/src/WeekCard.tsx`
- Modify: `src/renderer/src/MainView.tsx`, `src/renderer/src/Icon.tsx`, `src/renderer/src/library.css`

**Interfaces:**
- Consumes: Tasks 2 and 3, and `saves` from `MainView` for the shelf.
- Produces:
  - `View` gains `{ kind: 'week'; planId: string }`. Sidebar plan rows open it and show the selected state. When `plans.get` returns null, the view falls back to Today.
  - `WeekView({ planId, saves, today })`. It loads `plans.get(planId)` on mount, on `saves:changed`, and when `today` changes.
  - The toolbar holds the plan name (screen title), `weekLabel`, and `chevron.left` and `chevron.right` icon buttons with aria-labels "Previous week" and "Next week". A `line` sits under the toolbar.
  - Day headers and columns follow "Decisions". Past columns are dimmed to 55% opacity.
  - `WeekCard({ item, onMenu })` follows the design system's week card: a 76 px photo, a title at 13 / 600 that wraps to two lines, meta "18 min" or "about 15 min", and a "from Fri" tag when rolled. The done look comes from the design system. The ⋯ button is a 26 px icon button with `aria-label="More"`, shown on hover and focus. Right-click and ⋯ both call `plans.itemMenu`.
  - The shelf sits at the bottom on `sidebar`, with the section title "Not planned yet", a count, and a row of week cards for `saves.filter(s => !s.planned)`, newest first.
  - Week changes slide the columns with `translateX` over 280 ms ease-out. The day fill bars use `scaleX` over 250 ms ease-out.

- [ ] **Step 1: Implement.** No drag yet. Cards show, the arrows work, and the menu moves and removes.
- [ ] **Step 2: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 3: Check** in `pnpm dev`: a plan row opens its week, the arrows page, and "Move to" moves a card.
- [ ] **Step 4: Commit** `feat: week view with a card menu and the shelf`

---

### Task 5: Drag between days, reorder, and the shelf

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `src/renderer/src/WeekView.tsx`, `src/renderer/src/WeekCard.tsx`, `src/renderer/src/library.css`

**Interfaces:**
- Consumes: Tasks 2 to 4.
- Produces:
  - Each day column is a `SortableContext` with `verticalListSortingStrategy`, keyed by day. The shelf is one with `horizontalListSortingStrategy`. Sortable IDs are item IDs for plan cards and `save:<id>` for shelf cards. Columns before today are disabled droppables.
  - `onDragOver` updates the optimistic `days` with `applyMove`, `applyAdd` or `applyRemove`. `onDragEnd` sends the one matching write: `move`, `add` or `remove`. A refused write, or `onDragCancel`, drops the optimistic copy and reloads.
  - While dragging, incoming reloads replace the base data, and the optimistic copy is rebuilt from it with the pending move.
  - `DragOverlay` renders the lifted card at scale 1.04 with `shadow-lift`. The source spot keeps a ghost at 30% opacity. Cards make room over 280 ms with `cubic-bezier(.2,.8,.2,1)`. The overlay drops with no bounce.
  - Done cards aren't draggable.

- [ ] **Step 1: Install** `pnpm add @dnd-kit/core@6.3.1 @dnd-kit/sortable@10.0.0 @dnd-kit/utilities`
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 4: Check** in `pnpm dev`: drag a card to another day, reorder within a day, drag from the shelf onto a day, drag a card to the shelf, and a past column refuses the drop.
- [ ] **Step 5: Commit** `feat: drag plan items between days and to and from the shelf`

---

### Task 6: Check it in the running app

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1:** In `pnpm dev`:
  - Plan 7 saves over 7 days, open the plan from the sidebar, and see one card a day with "Week 1 of 1".
  - Drag a card to another day, quit the app, start it again, and see it stay there (the roadmap's restart check).
  - Reorder two cards within a day.
  - Drag a shelf save onto a day, and drag a card back to the shelf.
  - Use "Move to" from the ⋯ menu, and "Remove from plan".
  - Move a card with the keyboard: Tab to it, press Space, use the arrow keys, then Space again.
  - Delete the test plan from the dev database afterward.
- [ ] **Step 2:** Tick the roadmap's week view item and record the result, including the restart check.
- [ ] **Step 3: Commit** `docs: Phase 5b checked`
