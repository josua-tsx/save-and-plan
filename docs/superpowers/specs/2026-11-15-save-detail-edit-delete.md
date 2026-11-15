# Save detail page, edit, and delete

Status: approved direction, 2026-11-15. Waiting on spec review before a plan.

Related: [`docs/design.md`](../../design.md) FR-22 and FR-27, [`planning/save-and-plan-roadmap.md`](../../../planning/save-and-plan-roadmap.md).

## Problem

Clicking a card opens the link in the browser. A screenshot has no link, so clicking it does nothing. The app stores a summary, tags, text read from the image, and an image description for every save, and none of it is visible.

Nothing can be removed or corrected. There is no delete button for saves or plans, and a wrong title or note stays wrong. The database already drops a deleted save's plan items, but the screenshot and thumbnail files would stay on disk.

## Decisions

Made by the owner:

- Clicking any card opens its detail page. Nothing opens the browser straight from the grid.
- The detail page fills the main area, with a Back button. Back returns to the same view, filters, search, and scroll position.
- Saves and plans can be deleted. Deleting a save deletes its image files.
- Saves can be renamed and their note edited.

Proposed during discovery and not rejected:

- Only the title and note are editable. Summary, tags, image text, and image description stay read-only.
- A title typed by the owner wins over the extracted one, and Retry never overwrites it. Clearing it goes back to the extracted title.
- Delete asks for confirmation and names the plans that will lose the save. There is no undo.
- Plan delete lives in the week view's menu, with the same kind of confirmation.
- Deleting several selected saves at once is out of scope.

## Requirements

### Detail page

- **D-1:** Clicking a card in the library grid or the Home view opens that save's detail page. Selection still works as now: the check circle and Cmd+click select, and while anything is selected, a plain click toggles selection rather than opening.
- **D-2:** The page shows, top to bottom:
  - the screenshot, or the thumbnail when there is no screenshot, large and uncropped, or the note tile when there is neither
  - the title and the note, both editable in place
  - an "Open original" button for saves with a link, and the link itself
  - platform, author, length, and the saved date
  - the summary and the tags
  - a collapsed "Text in image" section holding the read text, shown only when there is some
  - the plans the save is in, each opening that plan's week view
  - Retry for partial saves, the same action as the card's
  - Delete
- **D-3:** Back, Escape, and Cmd+[ return to where the owner came from, with the same filters, search text, and scroll position.
- **D-4:** A save still processing shows what has arrived so far, and fills in as processing finishes, without a reload.
- **D-5:** A save deleted while its page is open, for example from another window, sends the page back to the library.
- **D-6:** Right-clicking a card shows a native menu: "Open original" for saves with a link, "Edit…", and "Delete…". Edit opens the detail page with the title selected. Delete asks as S-1 does. Added at the owner's request after the first build.

### Edit

- **E-1:** The title and note save when the field loses focus or Enter is pressed. In the note, Enter adds a line and Cmd+Enter saves. Escape puts back the value from before editing.
- **E-2:** A typed title is stored apart from the extracted title. Cards, search, plans, reminders, and AI arrangement all use the typed title when there is one.
- **E-3:** Clearing the typed title shows the extracted title again.
- **E-4:** A changed title or note updates keyword search right away, and the save is embedded again, as a changed note already is.
- **E-5:** The note has no length limit, as now. A title is limited to 200 characters.

### Delete a save

- **S-1:** Delete opens a confirmation. It names the save and lists every plan it is in. With no plans, it says only that the save and its images will be deleted.
- **S-2:** Confirming removes the save, its plan items, its jobs, its search index entry, and its screenshot and thumbnail files.
- **S-3:** The database row goes first, in one transaction. Files are removed after. A file that fails to delete leaves the save deleted and does not show an error.
- **S-4:** A processing step still running when its save is deleted does not bring the save back or leave a new file behind.
- **S-5:** After deleting, the app returns to the library, and the save is gone from the grid, the sidebar counts, Today, and every week view.

### Delete a plan

- **P-1:** The week view has a menu on the plan's title with "Delete plan…".
- **P-2:** The confirmation names the plan and the number of items. It says the saves stay in the library.
- **P-3:** Confirming removes the plan, its items, and its reminder. Saves are untouched. The app goes to Today.

## Edge cases

- **Image file already missing:** the detail page shows the note tile instead of a broken image, and delete still succeeds.
- **Duplicate link after delete:** saving the same link again creates a new save, since the old one is gone.
- **Save in a plan that is running today:** deleting it updates Today and the menu bar's item count. A reminder that already fired is not taken back.
- **Last item of a plan deleted:** the plan stays, empty. Deleting a save never deletes a plan.
- **Typed title on a save that later gets an extracted title:** the typed title stays.
- **Export after delete:** the export holds no trace of the deleted save or its files.

## Out of scope

- Deleting several selected saves at once.
- Undo or a trash for deleted saves.
- Editing summary, tags, image text, or image description.
- Replacing a save's screenshot or link.
- Folders, settings redesign, light/dark choice, import. These get their own discovery.
- The sticky "Not planned" filter after "Plan these". It is a separate small fix.

## Acceptance checks

- Clicking a screenshot card opens its page, with the image, read text, summary, and tags.
- Clicking a YouTube card opens its page, and "Open original" plays it in the browser.
- Back returns to a filtered, scrolled library at the same card.
- Renaming a save changes its card, its Today row, and its week view card. Retry afterward keeps the new name.
- Searching for a word that is only in the new title finds the save.
- Deleting a save that is in two plans lists both in the confirmation, then removes it from both. Its screenshot and thumbnail are gone from the app's data folder.
- Deleting a save while it is still processing leaves no file and no row behind after processing would have finished.
- Deleting a plan removes it from the sidebar and Today, and all its saves are still in All saves.

## Automated tests

- Deleting a save removes its row, plan items, jobs, search entry, and files, and a missing file does not fail it.
- A processing step that finishes after its save is deleted writes nothing.
- A typed title wins over extraction and Retry, and clearing it brings back the extracted title.
- Deleting a plan keeps its saves.
