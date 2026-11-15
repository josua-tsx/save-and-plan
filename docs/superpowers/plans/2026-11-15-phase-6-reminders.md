# Phase 6: Daily reminders. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each plan has a reminder time, 9:00 AM unless you change it. At that time a Mac notification lists the day's items, even with the window closed, and clicking it opens Today. The app lives in the menu bar, starts at login, and shows a reminder it missed while the Mac slept once after waking.

**Architecture:** The main process owns reminders. A pure `dueReminders` function decides which plans are due from the plans, today's items and the clock. A scheduler runs it every minute and on wake, shows one notification per due plan, and records `reminded_day` so a reminder never shows twice. The menu bar icon, the Dock, and start at login live in a small `appShell` module in main, with the menu template kept pure for tests, as `planMenu` is.

**Tech Stack:** Electron (`Tray`, `Notification`, `powerMonitor`, `app.dock`, `app.setLoginItemSettings`), better-sqlite3, React, Vitest. No new dependencies.

**Spec:** [`docs/design.md`](../../design.md) (FR-23, FR-24, FR-25, "Plan a week" step 5, "Reminder scheduler", the resource-use target of under 300 MB idle) and [`docs/design-system.md`](../../design-system.md) (Notification, section 9 copy). Roadmap: "Phase 6" in [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md).

**Not in 6:** the Settings window and a default reminder time setting. Reminders on days a plan has nothing left are skipped, not announced.

## Global constraints

- Everything in the earlier plans' Global Constraints still holds.
- Times are local `HH:MM` in 24-hour form, stored as text. They show as "9:00 AM".
- No network calls.
- Copy, exactly: "3 saves today, about 45 min", "1 save today, 18 min", "Remind at", "Open Save and Plan", "Save a link…", "Today: 2 left", "Today: done for today", "Open at login", "Quit Save and Plan". No "overdue", no guilt.
- `pnpm dev` never registers a login item. Only the installed app does.

## Decisions this plan adds to the design

- **One notification per plan.** At each plan's reminder time, a plan with unchecked items today gets a notification. The title is "3 saves today, about 45 min", with "about" when any length is a guess. The subtitle is the plan name. The body lists the item names, joined with ", ", in their order on Today. Days with nothing unchecked get no notification.
- **Shown once.** Showing a reminder sets the plan's `reminded_day` to today. A plan whose `reminded_day` is today is never due again that day.
- **Missed reminders.** A reminder is due any time after its time on the same day, so a check after waking, or after a late start, shows it once. A reminder from a previous day is never shown.
- **The scheduler** checks once a minute, on `powerMonitor` `resume`, and once at startup. Checks call `plans.today`, which rolls forward first, so the items are the same ones Today shows.
- **Clicking a notification** opens the main window, building it if it's closed, and switches to Today. Main keeps the request in a slot that the window takes once after loading, the same way the "Already saved" highlight works.
- **The menu bar icon** is a template image, so macOS tints it for light and dark menu bars. Its menu, top to bottom: "Open Save and Plan", "Save a link…", a separator, "Today: 2 left" (opens Today, and reads "Today: done for today" at 0; hidden when nothing is planned today), a separator, "Open at login" with a checkmark, a separator, "Quit Save and Plan". The menu rebuilds when it opens, so the count is current.
- **The Dock.** Closing the main window hides the Dock icon. Opening the window shows it again.
- **Start at login.** On the installed app's first run, the app turns on "Open at login" once and records `login_item_offered` in settings, so turning it off sticks. Launched at login, the app opens no window and shows no Dock icon. In `pnpm dev`, "Open at login" is greyed out.
- **Setting the time.** The New Plan sheet gains a "Remind at:" row with `<input type="time">`, defaulting to 09:00. The week view's toolbar gains the same field, labeled "Remind at", which saves on change. Changing the time to later today clears `reminded_day`, so the new time still fires today.

## Review focus

1. **Two checks in the same minute, or a wake right after a scheduled check:** the reminder shows once. Test in Task 2 (`a reminder shows once a day`).
2. **The Mac sleeps through 9:00 and wakes at 11:30:** the reminder shows once on wake, and not again at the next minute's check. Yesterday's missed reminder doesn't show. Test in Task 2 (`a missed reminder shows once after waking`).
3. **A plan whose items are all checked, or that has nothing today:** no notification. Test in Task 2 (`nothing left means no reminder`).
4. **A bad time from the renderer, such as "25:00", "9:00" or "":** refused, and the stored time is unchanged. Test in Task 1 (`setReminder refuses bad times`).
5. **The window is closed when a notification is clicked:** the window opens on Today, not Home. Test in Task 2 (`a click asks for Today once`).

---

## File structure

```
src/shared/types.ts             Plan.reminderTime, CreatePlanInput.reminderTime
src/shared/times.ts             isTime, timeLabel
src/main/db/database.ts         migration 7: plans.reminded_day
src/main/db/plans.ts            create takes reminderTime, setReminder, markReminded
src/main/reminders.ts           dueReminders, reminderText, createReminderScheduler
src/main/appShell.ts            trayTemplate, dock and login item handling
src/main/navigation.ts          one-shot "open Today" slot
src/main/index.ts, ipc.ts, windows/mainWindow.ts, src/preload/index.ts, src/shared/api.ts
resources/trayTemplate.png, resources/trayTemplate@2x.png
src/renderer/src/NewPlanSheet.tsx, WeekView.tsx, MainView.tsx
```

---

### Task 1: Reminder times in the database

**Files:**
- Create: `src/shared/times.ts`
- Modify: `src/main/db/database.ts`, `src/main/db/plans.ts`, `src/shared/types.ts`
- Test: `src/shared/times.test.ts`, `src/main/db/plans.test.ts`, `src/main/db/database.test.ts`

**Interfaces:**
- Produces:
  - `isTime(value: unknown): value is string` accepts `00:00` to `23:59` with two-digit hours.
  - `timeLabel(time: string): string` gives "9:00 AM", "12:30 PM", or "12:00 AM" for midnight.
  - Migration 7: `ALTER TABLE plans ADD COLUMN reminded_day TEXT`.
  - `Plan.reminderTime: string`. `CreatePlanInput.reminderTime: string`. `create` refuses a time that fails `isTime`.
  - `setReminder(planId: string, time: string, today: string, nowTime: string): boolean`. It refuses a bad time or an unknown plan. When `time > nowTime`, it clears `reminded_day`.
  - `markReminded(planId: string, today: string): void`
  - `reminderRows(): { plan: Plan; remindedDay: string | null }[]` lists every plan.

- [ ] **Step 1: Write the failing tests.**
  - `times read as the clock does`. `isTime('09:00')` and `isTime('23:59')` are true. `'9:00'`, `'24:00'`, `'12:60'`, `''` and `9` are false. `timeLabel('09:00')` is "9:00 AM", `timeLabel('12:30')` is "12:30 PM", and `timeLabel('00:15')` is "12:15 AM".
  - `create stores the reminder time`. A plan created with `'07:30'` reads back `reminderTime: '07:30'`. One with `'7:30'` is refused.
  - `setReminder refuses bad times`. `'25:00'`, `'9:00'`, `''`, and an unknown plan return false, and the stored time is unchanged.
  - `a later time clears today's reminder`. After `markReminded(id, today)`, `setReminder(id, '18:00', today, '10:00')` clears `reminded_day`. `setReminder(id, '08:00', today, '10:00')` keeps it.
  - In `database.test.ts`: `migration 7 adds reminded_day`.
- [ ] **Step 2: Run** `pnpm exec vitest run src/shared src/main/db`. Expected: FAIL.
- [ ] **Step 3: Implement.** Update existing `create` calls in tests and the IPC handler to pass `reminderTime`. The handler passes `String(input?.reminderTime ?? '09:00')`.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: reminder times on plans`

---

### Task 2: Reminder scheduler and notifications

**Files:**
- Create: `src/main/reminders.ts`, `src/main/navigation.ts`
- Modify: `src/main/index.ts`, `src/main/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`
- Test: `src/main/reminders.test.ts`, `src/main/navigation.test.ts`

**Interfaces:**
- Consumes: Task 1, and `PlansRepo.today`.
- Produces:
  - `dueReminders(rows: { plan: Plan; remindedDay: string | null }[], today: TodayView, nowTime: string): TodayPlan[]`. A plan is due when it has a block in `today.plans` with an unchecked item, `reminderTime <= nowTime`, and `remindedDay !== today.day`.
  - `reminderText(block: TodayPlan): { title: string; subtitle: string; body: string }`. The title counts and sums only unchecked items.
  - `createReminderScheduler(deps: { check(): void; every(ms: number, fn: () => void): () => void; onResume(fn: () => void): () => void }): { start(): void; stop(): void }`. `start` checks once, then every 60 000 ms and on each resume.
  - `createNavigation(): { request(view: 'today'): void; take(): 'today' | null }`
  - `Api.app.takeNavigation(): Promise<'today' | null>` and `Api.app.onNavigate(cb: (view: 'today') => void): () => void`, on the channels `app:takeNavigation` and `app:navigate`.
  - In `index.ts`, a check calls `plans.today(localDay(now))` and `plans.reminderRows()`. For each due block it shows `new Notification({ title, subtitle, body })`, calls `markReminded`, and on click requests Today, shows the main window, and sends `app:navigate`.

- [ ] **Step 1: Write the failing tests.**
  - `a reminder is due after its time on its day`. 09:00 is due at 09:00 and at 11:30, and not due at 08:59.
  - `a reminder shows once a day`. With `remindedDay` equal to today, the plan is not due.
  - `a missed reminder shows once after waking`. A scheduler built with fake `every` and `onResume` calls `check` on start, on each tick, and on resume. Combined with `dueReminders` over rows that `markReminded` updates, a wake at 11:30 gives one notification, and the next tick gives none. A `remindedDay` of yesterday with no block today gives none.
  - `nothing left means no reminder`. A block whose items are all done, or no block, is not due.
  - `the notification reads as the design copy says`. Three unchecked items of 15, 18 and 12 minutes, one guessed, give "3 saves today, about 45 min". One known 18-minute item gives "1 save today, 18 min". The subtitle is the plan name. The body is the names joined with ", ".
  - `a click asks for Today once`. After `request('today')`, `take()` returns `'today'` and then null.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/reminders.test.ts src/main/navigation.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, and wire the scheduler in `index.ts`. Stop it on `will-quit`.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: daily reminder notifications`

---

### Task 3: Menu bar icon, Dock, and start at login

**Files:**
- Create: `src/main/appShell.ts`, `resources/trayTemplate.png` (16 px), `resources/trayTemplate@2x.png` (32 px)
- Modify: `src/main/index.ts`, `src/main/windows/mainWindow.ts`
- Test: `src/main/appShell.test.ts`

**Interfaces:**
- Consumes: `MainWindow`, `SaveWindow.open(null)`, `PlansRepo.today`, `SettingsStore`, Task 2's navigation.
- Produces:
  - `trayTemplate(state: { left: number | null; openAtLogin: boolean; canSetLogin: boolean }, act: { open(): void; saveLink(): void; openToday(): void; toggleLogin(): void; quit(): void }): MenuItemConstructorOptions[]`. `left` is null when nothing is planned today.
  - `createMainWindow({ showOnStart: boolean })`. With `false` it builds no window until `show` is called. `MainWindow` gains `onClosed(fn: () => void)` and `onShown(fn: () => void)`, used to hide and show the Dock.
  - `shouldOfferLogin(settings: SettingsStore, packaged: boolean): boolean` is true only on the installed app's first run.
  - The icon is a 16 pt outline glyph (the sidebar's `bookmark` shape) drawn black on transparent, loaded with `nativeImage.createFromPath` and `setTemplateImage(true)`.

- [ ] **Step 1: Write the failing tests.**
  - `the menu lists today's count`. With `left: 2`, the items read "Open Save and Plan", "Save a link…", separator, "Today: 2 left", separator, "Open at login", separator, "Quit Save and Plan". With 0, it reads "Today: done for today". With null, there is no Today item and no extra separator.
  - `open at login is a checkmark that greys out in dev`. The item is `type: 'checkbox'` and checked from `openAtLogin`. It's disabled when `canSetLogin` is false.
  - `login is offered once on the installed app`. It's true once, false after the setting is recorded, and false whenever `packaged` is false.
- [ ] **Step 2: Run** `pnpm exec vitest run src/main/appShell.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, including the two PNGs. Keep a module-level reference to the `Tray` so it isn't garbage collected. Read `app.getLoginItemSettings().wasOpenedAtLogin` for `showOnStart`.
- [ ] **Step 4: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `feat: menu bar icon, Dock hiding, and start at login`

---

### Task 4: Reminder time in the sheet and the week view, and opening Today

**Files:**
- Modify: `src/renderer/src/NewPlanSheet.tsx`, `src/renderer/src/WeekView.tsx`, `src/renderer/src/MainView.tsx`, `src/renderer/src/library.css`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  - `Api.plans.setReminder(planId: string, time: string): Promise<boolean>`, on channel `plans:setReminder`. Main passes today and the current `HH:MM`, and sends `saves:changed` on success.
  - The sheet's "Remind at:" row sits after "Per day:", with a 28 px `<input type="time">` defaulting to `09:00`. A bad value disables Create Plan, with "Pick a time." under it.
  - The week toolbar holds a "Remind at" label and a time field before the arrows. It saves on change when `isTime` passes.
  - `MainView` calls `app.takeNavigation()` after the first load, and subscribes to `app.onNavigate`. Both switch to Today.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `feat: set a plan's reminder time`

---

### Task 5: Check it in the running app

**Files:**
- Modify: `planning/save-and-plan-roadmap.md`

- [ ] **Step 1:** In `pnpm dev`:
  - Create a plan with "Remind at" two minutes ahead, close the window, and see the notification on time with the right title and items.
  - Click it, and see the window open on Today.
  - See the Dock icon go away when the window closes and come back when it opens. Use the menu bar menu's "Open Save and Plan", "Save a link…", "Today", and "Quit".
  - Change the time in the week view to a minute ahead, and see it fire again today.
  - Delete the test plan afterward.
- [ ] **Step 2:** Ask the owner to check, with the installed app from `pnpm build:mac`: it starts at login after a restart, it shows a reminder missed during sleep once on wake, and its idle memory with the window closed is under 300 MB.
- [ ] **Step 3:** Tick the roadmap items and record the result.
- [ ] **Step 4: Commit** `docs: Phase 6 checked`
