# Settings redesign: theme, export, import

Status: approved and built, 2026-11-15.

Related: [`docs/design.md`](../../design.md) FR-26 (export), [`docs/design-system.md`](../../design-system.md), [`2026-11-15-folders.md`](2026-11-15-folders.md).

## Problem

Settings has one "AI" tab with the Gemini key. The save shortcut can only change from a banner that shows when the shortcut is taken. Export lives only in the menu bar menu, and there is no import. The app follows macOS light or dark with no way to pick. The library's filter menus put their arrow against the right edge.

## Decisions

Made by the owner:

- Import adds the export's saves to the library and skips saves already there. It never replaces the library.
- Theme offers System, Light, and Dark. System is the default.
- The window uses macOS-style tabs across the top: General, Library, AI.

Proposed here:

- Plans don't come in on import. They're dated and short-lived, and a merged plan could double-book days. Folders do come in.
- Export stays in the menu bar menu as well.
- No import from other apps, CSV, or a zip. Import reads the folder Export writes.

## Requirements

### Window

- **S-1:** Three tabs, General, Library, and AI, each an icon over a label, as the AI tab is now. The window remembers nothing between openings and starts on General.
- **S-2:** Each tab is a two-column form: right-aligned labels ending in a colon, controls on the left edge of the second column. The window fits its tallest tab without scrolling.

### General

- **S-3:** "Appearance:" is a three-way segmented control: System, Light, Dark. Choosing applies to every window at once and survives restarts.
- **S-4:** "Save shortcut:" shows the current shortcut in a field. Clicking it and pressing keys sets a new one, using the banner's capture rules. A taken shortcut reads "That one is used by another app. Try another." and keeps the old one.

### Library

- **S-5:** "Export:" has an "Export library…" button. It runs the same export as the menu bar item and then reveals the new folder in Finder.
- **S-6:** "Import:" has an "Import library…" button. It opens a folder picker titled "Import library". A folder without a `library.db` reads "That folder isn't a Save and Plan export."
- **S-7:** Import adds each save whose ID isn't already in the library, except a link save whose link is already saved. It copies the save's screenshot and thumbnail, its note, title, summary, tags, text, and search data, so nothing is processed again. A save still processing in the export starts processing here.
- **S-8:** Folders come in by name, ignoring case. An existing folder with the same name gets the imported saves added; a new name becomes a new folder.
- **S-9:** When done, the status line reads "Added 12 saves. Skipped 3 already here." or "Nothing new. All 15 saves are already here." The library updates without a restart.
- **S-10:** An export made by an older version of the app imports. An export from a newer version is refused with "This export is from a newer version of Save and Plan. Update the app first."

### AI

- **S-11:** The Gemini key form, as it is now.

### Filter menus

- **S-12:** The library's status and source menus get 28px of right padding and a custom chevron 10px from the right edge, so the text never runs under the arrow.

## Edge cases

- **Import while saves are processing:** fine. Imported rows are new IDs and don't touch the queue's current work.
- **Import of the library's own export:** every save is skipped, so the count reads "Nothing new".
- **A save's image is missing from the export:** the save comes in without it, as a save whose image was deleted.
- **Import fails part way:** the database insert is one transaction, so either all saves come in or none. Copied images for a failed import are deleted.

## Acceptance checks

- Switch to Light with macOS in dark mode: both windows turn light, and stay light after a restart.
- Export, delete three saves, import the export: those three come back with their images and folders, and nothing else doubles.
- Import an export from the app's first release.
- The status menu's longest label, "Not planned", ends 10px before the arrow.

## Automated tests

- Import adds new saves, skips known IDs and known links, and reports both counts.
- Import merges folders by name and adds memberships.
- Import upgrades an old export and refuses a newer one.
- Import copies the images it needs and none it doesn't.
- The theme setting is stored and read back, and an unknown value reads as System.
