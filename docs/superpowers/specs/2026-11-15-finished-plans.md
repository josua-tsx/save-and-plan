# Finished plans

Status: approved and built, 2026-11-15.

Related: [`docs/design.md`](../../design.md) FR-19 to FR-25 (plans), [`2026-11-15-save-detail-edit-delete.md`](2026-11-15-save-detail-edit-delete.md).

## Problem

When the last item of a plan is checked, the plan vanishes. The sidebar row goes away, reminders stop, and the plan stays in the database with no way back except the "In plans" link on one of its saves. Its saves count as Planned forever, so "Not planned" and "Plan these" skip them. Nothing marks the moment.

## Decisions

Made by the owner: build the three changes below. Asked about neither deleting nor archiving.

Proposed here:

- A plan is finished when it has items and every one is done. Unchecking any item makes it a running plan again.
- The finish day is the local day of the latest `done_at` among its items.
- No notification, streaks, or statistics. No prompt to delete on finishing.

## Requirements

### Marking the finish

- **P-1:** A finished plan shows "Plan finished" in place of its progress headline on Today and in the week view's toolbar, with one line under it: `<n> saves, <time>, over <d> days`. Time is the sum of item minutes, written as "about 3 h" or "45 min", with "about" only when a length was guessed. Days run from the start day to the finish day, counted inclusively.
- **P-2:** The line uses singular forms: "1 save", "1 day".

### Way back

- **P-3:** On its finish day, a finished plan keeps its sidebar row and its place on Today.
- **P-4:** After that day, the row leaves the sidebar and the plan is listed under a "Finished plans" section at the bottom of Today. Each entry shows the name, `<n> saves`, and the dates, and opens the week view. The section is hidden when there are none.
- **P-5:** A finished plan's week view hides the Arrange pill and the "Not planned yet" shelf, and doesn't accept drops. Checking items off and "Plan options" still work. Unchecking an item makes it a running plan: it returns to the sidebar and the unchecked item rolls forward to today as it does now.
- **P-6:** Reminders stay off for a finished plan, as now.

### Releasing the saves

- **P-7:** A save counts as Planned only while it is in a plan that isn't finished. Done is unchanged.

## Edge cases

- **Plan with no items:** can't exist today, so never finished.
- **Item added to a finished plan:** not possible from the UI under P-5. If it happens through another path, the plan is simply running again.
- **Plan deleted from the Finished list:** same confirmation as now.
- **Saves deleted until the plan has no items:** the plan is deleted with its last item removal as today, or stays as is if that isn't how it works now. No change here.

## Acceptance checks

- Check the last item of a plan: Today and the week view say "Plan finished" with correct counts, and the sidebar row stays.
- Change the clock to the next day: the row is gone from the sidebar, and the plan is under "Finished plans" on Today and opens.
- In its week view, there's no Arrange pill or shelf. Uncheck an item and the plan is back in the sidebar.
- The saves of a finished plan appear under "Not planned" if they are not done, and under "Done" if checked.

## Automated tests

- A plan is finished only when all items are done, and unchecking reopens it.
- The finish day is the latest done day.
- A finished plan's saves are not Planned, and a running plan's still are.
- The summary line for 1 and many saves and days, and for guessed and known lengths.
- The sidebar and Finished list split by finish day.
