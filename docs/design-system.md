# Save and Plan: design system

Status: approved
Last updated: 2026-11-15
Source of truth: the design canvas at https://claude.ai/artifact/3oPJwsDTe3uwSyYcjhGHvY (private). Where this file and the canvas disagree, this file wins and the canvas gets fixed; the known gaps are listed at the end.

This is the reference for building the Electron app so every screen comes out the same. Values are exact. If a screen needs something that isn't here, add it here first.

## 1. Principles

- **Plain, native Mac.** White windows, a light gray sidebar, SF Pro, one accent. It should look like an app Apple could ship next to Reminders and Notes.
- **Thumbnails are the color.** Chrome stays gray. The only colored UI is the system accent, used for checks, the time budget, today's date, selection, and the primary button.
- **Saving leads.** The first screen is Home, built around a save box. Planning is one click away, never hidden, never first.
- **Motion is rare and fast.** Under 300 ms, `transform` and `opacity` only, spent on a few moments: a check-off, the budget bar, a save landing, Arrange with AI. Frequent actions don't animate. See section 8 and the Motion section of [design-references.md](design-references.md).

## 2. Color

Light values first, dark second. Dark follows the macOS setting; nothing animates on the switch.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `bg` | `#FFFFFF` | `#1E1E1E` | Window and content background |
| `sidebar` | `#F5F5F7` | `#28282A` | Sidebar, the week view's "Not planned yet" shelf, the Home save box footer |
| `control` | `#FFFFFF` | `#3A3A3C` | Button and field surfaces |
| `label` | `#1D1D1F` | `#F5F5F7` | Primary text |
| `label2` | `#6E6E73` | `#A1A1A6` | Secondary text, meta, counts |
| `label3` | `#8E8E93` | `#8E8E93` | Placeholders, search icon |
| `line` | `#E5E5EA` | `#3A3A3C` | Hairlines, card borders |
| `track` | `#E9E9ED` | `#3A3A3C` | Empty part of progress bars |
| `ring` | `#C7C7CC` | `#636366` | Unchecked checkbox border |
| `tile` | `#F5F5F7` | `#2C2C2E` | Placeholder tiles (processing, "+2") |
| `folderBack` | `#E9E9EE` | `#2C2C2E` | Back of a source folder |
| `accent` | `#007AFF` | `#0A84FF` | The one accent. Follows the system accent if you can read it |
| `onAccent` | `#FFFFFF` | `#FFFFFF` | Text on accent |
| `selection` | `rgba(0,0,0,.08)` | `rgba(255,255,255,.10)` | Selected sidebar row, kbd background |
| `fill` | `rgba(0,0,0,.055)` | `rgba(255,255,255,.08)` | Search field, segmented control track |
| `scrim` | `rgba(0,0,0,.25)` | `rgba(0,0,0,.45)` | Behind a sheet |
| `badge` | `rgba(0,0,0,.66)` | same | Duration badge on thumbnails, white text |

Frosted surfaces (use `backdrop-filter`; fall back to the solid `control` color where blur is unavailable):

| Surface | Fill | Blur |
|---|---|---|
| Floating bars (selection bar, Arrange pill) | `rgba(255,255,255,.86)` | `blur(20px) saturate(1.6)` |
| Save window, notification | `rgba(246,246,246,.80)` | `blur(30px) saturate(1.5)` |
| Source folder front | `rgba(246,246,248,.60)` | `blur(12px) saturate(1.6)` |

Dark frosted fills: `rgba(44,44,46,.86)` for floating bars, `rgba(40,40,42,.80)` for windows.

Fixed colors: traffic lights `#FF5F57` `#FEBC2E` `#28C840`, dimmed `#D1D1D6`. Never introduce a second accent, a tinted background, or a gradient.

The AI glow (section 7, Arrange pill) is the accent at low alpha: `0 0 0 1.5px rgba(0,122,255,.7), 0 0 22px 3px rgba(0,122,255,.35), inset 0 0 26px rgba(0,122,255,.16)`.

## 3. Type

One family: the system font (`-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`). Sizes of 20 px and up use SF Pro Display, which the system stack handles on its own. No serif, no display face.

| Role | Size / weight | Tracking | Where |
|---|---|---|---|
| Page title | 34 / 700 | −0.02em | "Today", "Your saves" |
| Screen title | 17 / 600 | −0.01em | Toolbar titles: "All saves", "Weeknight recipes", "New Plan" |
| Section title | 15 / 600 | 0 | "Tomorrow", "Not planned yet", "Just saved" |
| Big number | 20 / 600 | −0.02em | Day numbers in the week header |
| Card title | 14 / 600 | 0 | Save card and Today row titles |
| Body | 13 / 400 | 0 | Everything else, including buttons and sidebar rows |
| Note | 13 / 400, `label2` | 0 | The user's note under a title |
| Meta | 12 / 400, `label2` | 0 | Platform, date, duration, counts |
| Small meta | 11 / 400, `label2` | 0 | Tags, kbd, sidebar section labels (11 / 600) |
| Search placeholder | 17 / 400, `label3` | 0 | Library search |
| Save box | 20 / 400 | −0.01em | Home "Paste a link to save it" |

Line height 1.4 for body, 1.1 to 1.25 for titles. Numbers that change (minutes, counts, dates) use `font-variant-numeric: tabular-nums` so nothing shifts. Body text never goes below 11 px; 11 px gray must still be `#6E6E73` or darker on white.

## 4. Spacing, radius, elevation

**Grid.** 8 px. Allowed values: 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48. Toolbar height 52. Sidebar width 232. Minimum window 1180 × 720; the canvas is drawn at 1280 × 800.

**Content widths.** Library and week view: content starts 32 px from the sidebar. Home: 40 px. Today: a 720 px column centered in the main area.

**Radius.**

| Token | px | Where |
|---|---|---|
| `r-xs` | 4 | kbd, 24 px thumbnails, segmented selected pill |
| `r-sm` | 6 | Text fields, icon buttons, 48 px thumbnails, tags |
| `r-control` | 7 | Buttons, sidebar rows, segmented control track |
| `r-md` | 8 | Row thumbnails (76 × 48), note tiles |
| `r-lg` | 10 | Grid tiles, week cards, folder cards |
| `r-xl` | 12 | Floating bars, sheets, window corners |
| `r-panel` | 16 | Save window, folder body |
| `r-pill` | 999 | Pills, counters |

**Shadow.**

| Token | Value | Where |
|---|---|---|
| `shadow-control` | `0 1px 1px rgba(0,0,0,.04)` | Buttons |
| `shadow-selected` | `0 1px 2px rgba(0,0,0,.16)` | Selected segment |
| `shadow-float` | `0 1px 2px rgba(0,0,0,.06), 0 10px 28px rgba(0,0,0,.14)` | Floating bars |
| `shadow-sheet` | `0 0 0 1px rgba(0,0,0,.10), 0 24px 64px rgba(0,0,0,.30)` | Sheets, save window, notification |
| `shadow-lift` | `0 16px 32px rgba(0,0,0,.24)` | A card being dragged |
| `shadow-peek` | `0 2px 8px rgba(0,0,0,.16)` | Cards peeking out of a folder |

Cards in the grid have no shadow and no border; the photo is the card. Week cards and note tiles have a 1 px `line` border and no shadow.

## 5. Icons

SF Symbols, regular weight, 16 pt in the sidebar and toolbars, 12 to 14 pt inside buttons. On the canvas they are hand-drawn 1.4 px stroke outlines; the app uses the real symbols:

| Place | Symbol |
|---|---|
| Save a link | `plus` |
| Home | `house` |
| All saves | `bookmark` |
| Today | `checkmark.circle` |
| Plan | `calendar` |
| Settings | `gearshape` |
| Search | `magnifyingglass` |
| Link row in the save window | `play.rectangle` for YouTube, `link` otherwise |
| Arrange with AI | `sparkle` (only on this control) |
| Dropdown chevron | `chevron.down` |
| Week navigation | `chevron.left` / `chevron.right` |

Sidebar icons in the main group are `accent`; icons in the footer group and in gray buttons are `label2`. Never use emoji.

## 6. Layout

**Window.** Sidebar on the left (232 px, `sidebar` color, 1 px `line` on its right edge), content on the right. Traffic lights sit in a 52 px band at the top of the sidebar; the content side has a 52 px toolbar with no background and no bottom border, except the week view, which draws a `line` under its toolbar because the day columns start right beneath it.

**Sidebar** (padding 0 12 12, rows 30 px high, 7 px radius, 1 px gap):

1. "Save a link" button: 32 px, `accent` fill, white 600 text, `⌃⌥S` as a kbd on the right. 10 px below it.
2. Home, All saves (count on the right).
3. Section label "Sources" (11 / 600 `label2`, 18 px above, 6 px below), then one row per source with an 18 px square thumbnail (`r-xs`) of its newest save and a count. Sources appear in order of save count.
4. Footer, pushed to the bottom, separated by a `line` above: Today ("1 left"), the current plan, Settings. These rows use `label2` for text and icon.

The selected row has `selection` fill and weight 500. Counts are 12 / `label2`, tabular.

**Home.** Toolbar: "Sample data" tag and a 300 px search field on the right. Then: page title with meta beside it; the save box; "Just saved" (4 cards); "By source" (6 folders in a row); a 46 px Today bar along the bottom with a `line` above it.

**Library.** Toolbar: screen title, count, tag. Then a row with the 44 px search field, an "Any status" menu and an "All sources" menu. Then a 4-column grid, 24 px gaps, 212 px row pitch. When anything is selected, the floating selection bar appears (section 7).

**Today.** A 720 px column: date (13 `label2`), page title, the budget bar block, the plan's rows, Tomorrow, Not planned yet. Toolbar holds only the tag.

**Week view.** Toolbar: title, week navigation, tag. Day header 52 px tall with number, weekday, total and a 3 px fill bar. Seven 149 px columns separated by `line`. Cards 133 × 150 at 8 px insets, 158 px row pitch. "Not planned yet" shelf at the bottom on `sidebar`. Arrange pill floating bottom right.

## 7. Components

**Button.** 28 px high, 0 14 px padding, `r-control`, 13 px. Secondary: `control` fill, 1 px `line`, `shadow-control`. Primary: `accent` fill, white, weight 500. Large variants: 32 px in floating bars, 36 px for the Home save button. Pressed: scale .97 over 120 ms. Icon button: 26 × 26, `r-sm`, no fill, `label2`.

**Segmented control.** Track `fill`, `r-control`, 2 px padding. Segments 3 px 12 px padding, 13 px. Selected segment: `control` fill, `r-xs`+1, weight 500, `shadow-selected`.

**Text field.** 28 px, `r-sm`, 1 px `line`, `control` fill, 0 8 px padding, 13 px. In the New Plan sheet the label sits to the left, right-aligned in an 80 px column, ending in a colon.

**Search field.** 44 px, `fill`, `r-xl`−1 (11 px), 0 14 px padding, 17 px text, `magnifyingglass` 18 pt in `label3`. Placeholder: "Describe what you remember…". Home's toolbar version: 30 px, 13 px text, 300 px wide.

**Save box (Home).** 1 px `line` card, `r-xl`+2 (14 px), `shadow-float` at half strength. Top row 60 px: `link` icon in `accent`, 20 px field "Paste a link to save it", 36 px primary button "Save ↵". Footer row on `sidebar` with three hints: `⌃⌥S` from any app, `⌘V` a copied link, drop a screenshot.

**Save card (grid tile).** Photo 130 px tall, `r-lg`, `object-fit: cover`; 8 px gap; title 14 / 600 on one line (ellipsis); optional note 13 `label2`; meta 12 `label2` "Platform · date · state". Variants:
- *Video:* duration badge bottom right, 11 / 600 white on `badge`, 2 6 px padding, `r-xs`+1.
- *Note only:* no photo; a tile with `bg` fill, 1 px `line`, the note at 15 px inside.
- *Processing:* `tile` fill with a slow light sweep (section 8); title "Processing…" in `label2`.
- *Partial:* `tile` fill, one line of explanation in 13 `label2`, a small Retry button; meta ends "· Partial".
- *Selected:* 2.5 px `accent` outline at 2 px offset, plus a 22 px `accent` disc with a white check and 2 px white border, top left.
- *Done:* meta ends "· Done"; the card itself does not gray out in the grid.

**Today row.** 10 px vertical padding, `line` above (the first row has none, the last has one below). Left to right: 22 px checkbox, 76 × 48 thumbnail `r-md`, title 14 / 600 with note 13 `label2` under it, optional tag, duration 12 `label2` right-aligned in 84 px. Done: checkbox filled `accent` with white check, title 400 weight and struck through, text `label2`, thumbnail at 55% opacity, tag hidden. The row stays in place when checked.

**Checkbox.** 22 px circle, 1.5 px `ring` border. Checked: `accent` fill, white 2 px check. The check stroke draws in over 180 ms. Pressed scale .96.

**Budget bar.** 8 px tall, `r-xs`, `track` with an `accent` fill that scales from the left. Label above: "30 of 45 min" 15 / 600 tabular, "15 min left today" 12 `label2`, and the plan name on the right. The week header uses the same bar at 3 px with `ring` as the fill color for other days and `accent` for today.

**Tag.** 11 px `label2`, 1 px `line`, `r-sm`−1 (5 px), 1 7 px padding. Used for "from Fri", "Sample data".

**Kbd.** 11 px, `selection` fill, `r-xs`, 1 5 px padding. On `accent` surfaces: `rgba(255,255,255,.22)`.

**Source folder.** 186 px tall (146 inside Home). A `folderBack` body `r-panel`−2 starting 30 px down; 100 × 124 cards with a 3 px white border, `r-lg`, `shadow-peek`, peeking above the top edge (fanned −6°, 0°, +6° for three; one card at −4° alone); a frosted front (section 2) covering the bottom 96 px with the source name 15 / 600 and "9 saves" meta, and a 26 px `⋯` disc. Hover lifts the cards 10 to 12 px over 220 ms. Note-only saves peek as small white cards with 11 px text.

**Floating selection bar.** Appears over the grid when a selection exists: bottom center, 16 px up, 44 px tall, frosted (section 2), 1 px `line`, `r-xl`, `shadow-float`. Contents: "3 selected" 13 / 600, total minutes 12 `label2`, Deselect (secondary 32), Plan… (primary 32). The grid keeps 60 px of bottom padding while it is shown. Enters by fading in over 150 ms; no slide.

**Arrange pill.** Bottom right of the week columns, 16 px in, 44 px tall, frosted, `r-pill`. Idle: `sparkle` in `accent` + "Arrange with AI" (13 / 500). Open: radius becomes `r-xl`; a 330 px field with the instruction, an Arrange button (72 px), a close icon button. Running: the button reads Stop, the day columns being arranged get the glow, and the shelf status reads "Arranging Sunday to Wednesday". Arranged: the button reads Undo; closing keeps the result. Content swaps without animating width.

**Week card.** 133 × 150, `r-lg`, 1 px `line`, photo 76 px, title 13 / 500 (wraps to two lines), meta 12 `label2`. Done: `label2` text, title 400 and struck through, photo 55%. Lifted (dragging): scale 1.04, `shadow-lift`, z above all. Drop target: cards below slide apart; a 2 px `accent` insertion line is acceptable in a list, never a tinted column.

**Sheet (New Plan).** 600 px wide, `bg`, `r-xl`, `shadow-sheet`, 24 px padding, over a `scrim`; sits 64 px from the top of the window. Title 17 / 600 with "3 saves selected" meta on the right. Form rows 16 px apart. The preview is a 1 px `line` card with one row per day: day 12 / 600, 40 px thumbnail `r-sm`, name, 8 px bar, "15 / 45 min" 12 `label2`. Cancel and Create Plan (primary) bottom right.

**Save window.** 560 × 150, frosted, `r-panel`, `shadow-sheet`, no traffic lights. Top row 13 px `label2`: platform icon, URL (ellipsis), platform name on the right. Middle: one 24 px field, "Add a note…". Footer on a `line` hairline: "Save ↵" (13 / 600) and "Esc" kbd, right-aligned. Already-saved state replaces the field with the existing save's 76 × 50 thumbnail, title 15 / 600, note, "Saved Nov 8 · 18 min" 11 meta, and the footer reads "Show in library ↵".

**Settings.** 620 × 320, standard window with a toolbar of three tabs (General, AI, Data) as 22 pt symbols over 11 px labels, the active tab on `selection`. Form rows as in the sheet, with a 200 px right-aligned label column.

**Notification.** 372 px, frosted, `r-panel`+4, `shadow-sheet`. 38 px app icon (`accent`, `r-lg`−1), title 13 / 600 "3 saves today, about 45 min", time 11 `label2`, one body line with the item names. No action buttons beyond the system's.

## 8. Motion

The rules come from the Motion section of [design-references.md](design-references.md). Exact values used on the canvas:

| Moment | What moves | Duration / easing |
|---|---|---|
| Button press | scale to .97 | 120 ms ease-out |
| Checkbox | fill and border color, check stroke draws | 150 ms, stroke 180 ms ease-out |
| Row done | thumbnail opacity, text color, strike color | 200 ms ease-out |
| Budget bar | `transform: scaleX()` from the left | 250 ms ease-out |
| Week day fill bar | same | 250 ms ease-out |
| Card moves (arrange, drop) | `transform: translate()` | 280 ms `cubic-bezier(.2,.8,.2,1)`, staggered 60 ms per column left to right |
| Week slide | whole week `translateX` | 280 ms ease-out |
| Thumbnail arrives | opacity 0→1, blur 2px→0 | 200 ms ease-out |
| Search reorder | tiles translate, leavers fade | 250 ms / 150 ms ease-out, after typing pauses |
| Floating bars | opacity | 150 ms ease-out |
| Folder hover | cards translate up to 12 px | 220 ms ease-out |
| Save window close | check draws 130 ms, then opacity + scale to .97 | 150 ms ease-out, under 300 total |
| Drag | card tracks the pointer with no easing; settles with no bounce | |

Loops, allowed only while something is actually happening and stopped when the window is hidden: the AI glow breathes (opacity .6 ↔ 1, 1.6 s) while a request runs; the processing sweep (1.4 s) while a save is processing.

Never animated: opening the save window, keyboard actions, hover on rows and buttons, the counter digits, the light/dark switch, list height. Under Reduce Motion: no transforms, no blur, no loops; fades only, and the glow becomes a still border.

## 9. Copy

- Sentence case everywhere, including buttons: "Save a link", "Plan these", "Not planned yet".
- Times: "18 min", "about 15 min" when the length is a guess, "30 of 45 min" for progress, "15 / 45" in tight headers.
- States: "Done · 9 min", "from Fri", "Processing…", "Couldn't read this post. Your link and note are saved."
- Plans: "day 3 of 7", "15 min left today", "done for today".
- No guilt: never "overdue", never red. Rolled-forward items get a plain "from Fri" tag.
- Use the real ellipsis character (…) and a middle dot with spaces ( · ) between meta parts.
- "Sample data" tags exist on the canvas only; the app never shows them.

## 10. Known gaps on the canvas

Bring these in line when building; don't copy them.

- Home's page title is 30 px; use 34.
- Home's content inset is 40 px; Library and week use 32. Use 32 everywhere except the Today column.
- Odd radii appear (5, 9, 11, 14, 18, 20, 22 px). Snap to the scale in section 4.
- Week card titles are weight 500; grid card titles are 600. Use 600 for both.
- Today's toolbar still has a "Save a link" button, duplicating the sidebar's. Remove it.
- The "Library: sources as folders" artboard predates Home and is redundant. Ignore it.
- The dark artboard covers Today only. Dark values for Home, Library and the week view come from the token table, not from a drawing.
- Source rows in the sidebar use the newest save's photo as the icon. If a source has no photo, show a neutral `tile` square, as the canvas does for Facebook and Instagram.
