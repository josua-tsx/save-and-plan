# Save and Plan: design references

Checked on 2026-11-14.

These are visual references for the six screens in [design.md](design.md). Each one comes with a note on what to copy and a link to where I found it. Most images are official App Store screenshots, product page images, or Apple press images. They are third-party screenshots kept here for personal reference only, so don't ship them or reuse them anywhere public.

The direction from the owner is native Mac feel, calm, light and dark following the system, thumbnails carry the color, and one distinct moment for the today strip. The shorthand was Raycast for the save window, mymind or Pinterest for the library, Things 3 for today, and Sunsama for the week. I checked each of those and kept the ones that held up.

## Save window

The save window is a 560x150 panel that opens over any app on Ctrl+Option+S, with the link prefilled and a note field. Enter saves.

### Raycast

![Raycast launcher](design-references/raycast-launcher.png)

![Raycast action panel](design-references/raycast-action-panel.png)

The launcher is one wide search field on top, a quiet list under it, and a footer bar that names the primary action and shows the key for more actions. Copy the footer for the save window. A single strip at the bottom saying "Save ↵" on the right and the detected platform on the left tells you what Enter does without a button. Raycast's own pitch is a single hotkey from anywhere, which is the same job ("Quick AI lives a single hotkey away" and "assigning hotkeys or aliases to common commands"). The save window only needs the top field and the footer, not the results list, so it stays at 150 px tall.

Sources: [Raycast homepage](https://www.raycast.com), [Raycast manual](https://manual.raycast.com/windows) (launcher image), [Raycast Quicklinks page](https://www.raycast.com/core-features/quicklinks) (action panel image).

### Apple Spotlight in macOS Tahoe 26

![Spotlight search bar in macOS Tahoe](design-references/spotlight-tahoe.jpg)

Spotlight in Tahoe is a single floating bar with nothing under it until you type, sitting high on the screen over whatever is open. That empty state is the closest match to a 560x150 save panel. Apple also added "quick keys", short strings like "ar" for add reminder, and lets apps expose actions to Spotlight through the App Intents API. That is worth a later look as a second way to save, but Electron can't adopt App Intents directly, so treat it as an idea only. I used the Tahoe 26 press release and didn't check what changed in macOS 27.

Source: [Apple Newsroom, macOS Tahoe 26 press release](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/).

### Raindrop.io browser extension

![Raindrop.io new bookmark panel](design-references/raindrop-new-bookmark.jpg)

This is the closest thing to the actual save window. It has a thumbnail on the left, the title, and a description line under it, then collection, tags, and the URL. Borrow the top row only. Show the fetched thumbnail and title next to the note field as soon as the link is detected, so you can confirm it's the right post. Skip collections and tags, since design.md drops both for the first version.

Source: [Save to Raindrop.io on the Mac App Store](https://apps.apple.com/us/app/save-to-raindrop-io/id1549370672).

### Apple HIG on panels

Apple says a panel "often floats above other open windows" and should generally not offer a minimize button. The save window is closer to a HUD-style panel than a window, so follow that and give it no traffic lights. The HIG also says panels should prefer simple controls and avoid text entry. The save window breaks that rule on purpose, because a note field is the whole point.

Source: [Human Interface Guidelines, Panels](https://developer.apple.com/design/human-interface-guidelines/panels).

## Library and search

The library is a grid of saves with search above it. Search works by describing what you remember.

### mymind

![mymind library with search field](design-references/mymind-library.jpg)

mymind puts a very large "Search my mind..." field at the top and a masonry grid of cards under it. There are no folders. The site says "Folders are dead. This is your personal search engine" and "Search by color, keyword, brand, date." This is the right model for Save and Plan, where search by meaning replaces tags. Copy the oversized search field with a sentence-like placeholder such as "Describe what you remember...". The grid lets each thumbnail keep its own aspect ratio, and that's where the color in the app comes from. Note cards without an image show as plain text cards in the same grid, which is what a screenshot-less save with only a note should look like.

Sources: [mymind.com](https://mymind.com), [mymind on the Mac App Store](https://apps.apple.com/us/app/mymind-extend-your-mind/id1532801185).

### Raindrop.io

![Raindrop.io masonry view](design-references/raindrop-masonry.jpg)

Raindrop is the more practical version of mymind. It has a normal Mac sidebar, a search bar on top, and a masonry grid that's tighter, with smaller gutters. It offers "Grid, Headlines, Masonry, or List view modes" and says saved pages, PDFs, and YouTube videos are fully searchable "down to every spoken word." The transcript search matches what Save and Plan does with YouTube transcripts. I'd take the tighter gutters from Raindrop and the larger search field from mymind. The sidebar is for collections, which Save and Plan doesn't have, so use the space for the filters in FR-16 (platform, done, planned) or drop the sidebar.

Source: [raindrop.io](https://raindrop.io).

### Readwise Reader

![Readwise Reader library list](design-references/readwise-reader-library.jpg)

Reader uses a list instead of a grid. Each row has a square thumbnail, title, a one-line excerpt, the source site, the author, the reading time ("17 mins", "4h 24min"), and tags. Reading time on each row is the detail to borrow. Save and Plan already stores video length, and showing "12 min" on each card makes the daily budget readable at a glance. The Later, Shortlist, and Archive tabs are also a useful pattern for "not planned, planned, done" if filter chips feel too heavy.

Source: [Readwise Reader](https://readwise.io/read) (og:image).

## Today strip

The strip at the top of the main window shows today's items, checkboxes, and time used against the daily budget. It's the one place that should look different from everything else.

### Things 3

![Things 3 Today and Upcoming](design-references/things3-today-upcoming.jpg)

Things' Today list is a title with a yellow star, a gray block of today's calendar events, then plain rows with a round checkbox, title, and a small gray project name under it. A "This Evening" group with a moon icon splits the day. Copy the restraint. The color on the whole screen is the star and the colored times in the event block, and the rest is gray and black. For Save and Plan, the strip can be one tinted block like Things' event box, with checkbox rows inside it. The tint is the distinct moment and the library below stays neutral. The App Store caption says "re-scheduling is as easy as drag and drop."

Source: [Things 3 on the Mac App Store](https://apps.apple.com/us/app/things-3/id904280696).

### Structured

![Structured timeline](design-references/structured-timeline.jpg)

This is the best reference I found for how time shows. Every row has its time range and duration ("8:15 - 8:45 AM (30 min)"). Done items get a filled check and a struck-through gray title. The current item shows "19 min remaining" with a partly filled icon, and gaps say "30min of free time?" in a single accent color. Save and Plan has no clock times, just a budget, so borrow the duration label on each row and the struck-through done state. The "free time" line is the right tone for the leftover budget too, something like "15 min left today". It's a soft question rather than a warning. The site says it "combines all your tasks and to-dos into a single visual timeline."

Source: [structured.app](https://structured.app) (hero image). The Mac App Store listing only showed phone screens, so I didn't use it.

### Sunsama (text only)

Sunsama's help docs describe the exact behavior Save and Plan needs. "The top of every task list shows a workload counter," which can show "the sum of your tasks' planned times and/or the sum of your actual times compared with the total planned time." Also, "At midnight, any uncompleted task will roll over to the next day." Put a counter like "25 / 45 min" in the strip header, right-aligned. Sunsama also leaves a faded "completion credit" on a day when you made progress but didn't finish, which is a gentle way to show partial work on a long tutorial.

Source: [Sunsama manual, Kanban Board basics](https://help.sunsama.com/docs/getting-started/basics/kanban-task-view/). I couldn't download Sunsama's screenshots because its image host (`r2.dev`) didn't resolve from this network.

### Todoist

![Todoist Today view](design-references/todoist-today.jpg)

Todoist's Today is a white page with round checkboxes colored by priority and a small meta line under each task. It's a fine fallback, but it looks more like a team tool than Things does. I'd use it only for the checkbox ring style: an outlined circle that fills on check, which reads well at small sizes.

Source: [Todoist on the Mac App Store](https://apps.apple.com/us/app/todoist-to-do-list-calendar/id585829637).

## New plan sheet

This is where you pick a date range, choose "spread evenly" or "by daily minutes", and preview the result.

### Things 3 quick entry

![Things 3 quick entry with date suggestions](design-references/things3-quick-entry.jpg)

Typing a date in Things' quick entry shows a small dropdown of matches, each with the full date and a relative hint ("Mon, Sep 22, in 7 days"). Borrow the relative hint for the date range fields. "Sat, Nov 21, in 7 days" is clearer than a bare date when you're planning a week. The quick entry itself is a white card with a title, notes, a checklist, and a tag pill, and it's a good size reference for a compact sheet.

Source: [Things 3 on the Mac App Store](https://apps.apple.com/us/app/things-3/id904280696).

### Todoist quick add

![Todoist quick add with natural language](design-references/todoist-quick-add.jpg)

Todoist highlights the parsed parts of what you type ("by Friday 13:00", "p1", "every Monday") inline, then turns them into chips below. The new plan sheet doesn't need free text for dates, but "Arrange with AI" does take an instruction. Showing which parts of "easy meals on weekdays, the long one on Sunday" the model picked up would make its output easier to trust.

Source: [Todoist on the Mac App Store](https://apps.apple.com/us/app/todoist-to-do-list-calendar/id585829637).

### Sunsama weekly planning (text only)

In Sunsama's weekly planning flow, "The What remains card shows whether the planned work fits in your week." That's the preview the new plan sheet needs. Show a row per day with its total minutes against the budget, and flag any day that goes over before you confirm.

Source: [Sunsama manual, Weekly Planning and Review](https://help.sunsama.com/docs/usage-guides/weekly-objectives/weekly-planning/).

### Apple HIG on sheets

On macOS, a sheet is "a cardlike view with rounded corners that floats on top of its parent window," and the parent is dimmed. Apple advises a "reasonable default size", since people don't expect to resize sheets, and suggests a new window instead for complex flows. The new plan sheet has a range, a mode, and a preview, which fits a sheet. Keep Cancel and a primary Create Plan button in the standard places. If the preview grows into a full week editor, open the week view instead.

Source: [Human Interface Guidelines, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets).

## Week view

This is seven day columns with drag and drop between them.

### TickTick kanban

![TickTick kanban with day columns](design-references/ticktick-day-columns.jpg)

This is the closest shipping match to a column-per-day list. It has a column header with a count ("Today 3", "Tomorrow 3"), cards with a checkbox and a blue date line, and a collapsed "Completed 1" group at the bottom of the column, with the done card grayed out. Copy the collapsed completed group. It keeps done items visible for the day without pushing remaining work down. Drop the avatars and colored tags.

Source: [TickTick on the Mac App Store](https://apps.apple.com/us/app/ticktick-to-do-list-calendar/id966085870).

### Akiflow

![Akiflow inbox and week calendar](design-references/akiflow-week.png)

Akiflow puts an inbox list on the left and a week calendar on the right, and each task block shows its duration ("1h 30m"). The left-inbox, right-week layout fits Save and Plan well. Unplanned saves on the left, the plan's days on the right, and you drag from one to the other. The site describes it as "one app for tasks & calendars." Save and Plan has no time slots, so use stacked cards in day columns rather than a time grid, but keep the duration on each card.

Source: [akiflow.com](https://akiflow.com).

### Notion Calendar

![Notion Calendar desktop](design-references/notion-calendar-week.png)

![Notion Calendar dragging an event](design-references/notion-calendar-drag.png)

Notion Calendar is the best reference for what dragging feels like. The dragged item lifts with a stronger shadow and border, and a ghost stays in place. The page says you can "drag and drop to edit Notion database items without leaving your calendar." Today's date is the only red element in the header (the "17" badge), which is a nice small way to mark today in the week view without a second accent color. The rest of the window is a dense calendar app, so take only the drag state and the today badge.

Source: [Notion Calendar product page](https://www.notion.com/product/calendar).

### Sunsama board (text only)

Sunsama's Board is one column per day with a date header, an add button, and the task list. You move tasks between days by "dragging and dropping them", by the calendar icon on the card, or by a "Start date" menu. Offer a menu fallback like that too, since dragging across seven columns with a trackpad gets tiring. I couldn't download Sunsama images (see the today strip section).

Source: [Sunsama manual, Kanban Board basics](https://help.sunsama.com/docs/getting-started/basics/kanban-task-view/).

## Settings and notification

### Raycast settings

![Raycast settings window](design-references/raycast-settings.png)

Raycast's settings window follows Apple's pattern. A fixed toolbar of icon-and-label panes (General, Appearance, Extensions, Advanced, About) sits under a title bar, and the active pane is highlighted. Save and Plan's settings are small (shortcut, reminder time, Gemini key, export), so two or three panes like "General" and "AI" are enough.

Source: [Raycast Quicklinks page](https://www.raycast.com/core-features/quicklinks).

### Apple HIG on settings windows

For macOS, Apple says the settings window opens from the app menu with Command-Comma. Its toolbar "remains visible and always indicates the active toolbar button." Dim the minimize and maximize buttons, retitle the window to match the pane, and reopen the last pane used. Apple also says to "minimize the number of settings" and not to duplicate system settings. So don't add a light/dark toggle, since the app follows the system anyway.

Source: [Human Interface Guidelines, Settings](https://developer.apple.com/design/human-interface-guidelines/settings).

### Apple HIG and Mac Help on notifications (text only)

Apple's notification rules fit the daily reminder closely. Use a short title with useful content, such as a headline. Don't include the app name, since the system shows the icon. Use sentence case. Don't send "multiple notifications for the same thing." Avoid notifications that tell people to do tasks in the app. For Save and Plan that means a title like "3 saves today, about 40 min" with the item names in the body, not "Time to get through your saves!". It also means one reminder per day, not a nag later. Clicking it should open the day, which the HIG expects ("they expect your app to display related content"), so don't add an "Open" action button. A "Snooze" action like Calendar's is fine. On the Mac, people choose Temporary or Persistent banners per app in System Settings. So the reminder shouldn't rely on staying on screen, and the today strip has to carry the same information when the app opens.

Sources: [Human Interface Guidelines, Notifications](https://developer.apple.com/design/human-interface-guidelines/notifications), [Mac Help, Notifications settings](https://support.apple.com/guide/mac-help/change-notifications-settings-mh40583/mac).

I couldn't find an official image of a macOS notification banner. The Mac Help page image shows Notification Center widgets, not a banner, so I left it out.

## Overall Mac feel

### Things 3 in dark mode

![Things 3 dark mode](design-references/things3-dark-mode.jpg)

Things in dark mode keeps the same layout as light mode and changes only the surfaces, which are near-black panels with gray text and the same accent colors. That's the bar for "light and dark following the system". Nothing moves and nothing gets its own dark-only styling. It also shows the standard Mac window chrome (traffic lights, a sidebar in a slightly different gray, a toolbar title that names the current list), which an Electron app has to imitate on purpose. The App Store caption calls it "a finely tuned Dark Mode."

Source: [Things 3 on the Mac App Store](https://apps.apple.com/us/app/things-3/id904280696).

### Apple's macOS Tahoe design

Apple describes Tahoe's design as Liquid Glass applied to "the desktop, Dock, in-app navigation, and toolbars." The Spotlight bar above is the clearest example of a translucent floating surface. In Electron, the practical takeaway is `vibrancy` on the save window and the sidebar, with opaque content areas for the grid, so thumbnails stay sharp. I didn't check how much of this carried into macOS 27, which is the app's target.

Source: [Apple Newsroom, macOS Tahoe 26 press release](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/).

## References I checked but didn't use

- **Alfred.** The Mac App Store screenshots are from a very old version, with a purple background and Snow Leopard-era chrome. The homepage HTML had no product screenshots I could fetch. Raycast covers the same pattern with current visuals. ([Alfred on the Mac App Store](https://apps.apple.com/us/app/alfred/id405843582), [alfredapp.com](https://www.alfredapp.com))
- **Are.na.** The og:image is the logo only. I didn't fetch any UI. ([are.na](https://www.are.na))
- **Matter.** The og:image shows the iPhone app only. ([getmatter.com](https://getmatter.com))
- **Pinterest.** Not checked. mymind and Raindrop cover masonry with a cleaner, personal-tool feel.
- **Amie.** The homepage hero image shows notes, not the week calendar, so it didn't fit. ([amie.so](https://amie.so))
- **Motion.** The og:image is a marketing card with no UI. ([usemotion.com](https://www.usemotion.com))
- **Apple Reminders.** The Reminders User Guide for Mac (now labeled "for macOS 27") only exposed the app icon as its page image. ([Reminders User Guide](https://support.apple.com/guide/reminders/welcome/mac))
- **Sunsama images.** The homepage images live on an `r2.dev` host that didn't resolve from this network, even with a public DNS lookup. The help docs cited above were readable.
- **Dribbble, Pinterest, and Mobbin concept shots.** Not checked, so every image here is from a shipping product.

## What to take

One reference per screen, the one I'd copy most:

- **Save window: Raycast**, with Raindrop's thumbnail-and-title row on top. Use one field, a footer that shows "Save ↵", and no buttons.
- **Library and search: mymind.** Use a big sentence-style search field over a masonry grid, with no folders, and let thumbnails carry the color. Add Reader's duration label on each card.
- **Today strip: Structured** for how time and done items look (duration on each row, struck-through done items, "15 min left today"), inside a single tinted block like the event box in Things.
- **New plan sheet: Sunsama's "What remains" idea** in a plain Apple sheet. Show a per-day total against the budget before you confirm, with relative date hints from Things.
- **Week view: TickTick's day columns** with a collapsed "Completed" group, Notion Calendar's lifted drag state, and Akiflow's unplanned list on the left.
- **Settings: the Apple HIG**, following Raycast's window. Use a fixed toolbar with two or three panes, opened with Cmd+Comma.
- **Notification: the Apple HIG.** Send one reminder a day, with the count and minutes in the title, and no "Open" button.

Things to avoid:

- **Accent colors on everything.** TickTick and Todoist color tags, priorities, and avatars. With thumbnails already carrying color, Save and Plan should keep the chrome gray and use one accent, for the today strip and today's date.
- **A time grid in the week view.** Akiflow, Notion Calendar, and Sunsama's calendar view all assume clock times. Save and Plan only has a daily budget, so use stacked cards in columns.
- **mymind's marketing style in the product.** Its App Store art uses big serif type over gradients, but the app itself is plain. Copy the app, not the ads.
- **Guilt in the copy.** Structured's "30min of free time?" is the tone to match. Avoid "overdue" in red, since rolled-forward items are normal in this app.

## Motion

Checked on 2026-11-14.

The owner wants the app to feel motion-focused, calm, and current, the way AI products feel right now. After going through the references below, my read is that the calm apps don't animate slowly. They animate rarely, and fast. Raycast has no open animation at all, and Linear's latest redesign is about taking visual noise out. The motion budget should go to a few moments that carry information, like a save landing, a day filling up, and the AI rearranging the week. Everything you do many times a day should feel instant.

Like the rest of this file, the images are official stills or screenshots kept for personal reference only. Most of the motion itself lives in videos, so those are linked instead.

### Where to browse motion

#### Mobbin

![Mobbin library](design-references/motion-mobbin.png)

Mobbin is a library of screenshots and recordings from shipping apps, and it now has a separate Animations section next to Apps, Screens, Flows, and UI Elements. It's mostly iOS and web, with little Mac, so use it for patterns rather than for chrome. Try "checkbox", "task complete", "skeleton", "drag and drop", "reorder", "AI generating", and "command palette". It also offers an MCP server on paid plans, so a coding agent can pull references directly.

Sources: [mobbin.com](https://mobbin.com), [Mobbin explore](https://mobbin.com/explore).

#### 60fps

![60fps homepage card](design-references/motion-60fps.png)

60fps is a gallery of short recorded interactions from apps, about 2,140 shots when I checked, plus sections for Motion, Snippets, and Storyboards. The filters include "AI" and "Apple", and those two are where to start. Search "loading", "checkmark", "list", "drag", and "AI". Many shots are playful onboarding or splash animations, which is more than this app needs. Skip those and look at the small state changes.

Sources: [60fps.design](https://60fps.design), [60fps shots](https://60fps.design/shots).

#### Recent (godly.website now redirects here)

godly.website now redirects to recent.design, which describes itself as design inspiration with categories for web, interface, branding, and motion. It's mostly websites and brand work. That makes it useful for a future landing page and not much for the app. I didn't save an image because the preview card is a collage of unrelated work.

Source: [recent.design](https://recent.design).

#### Rauno Freiberg

Rauno's craft page is a list of interaction prototypes with short recordings. The ones closest to this app are "Vanish Input", "Hold Enter to confirm", "Blur Reveal", "Staggered Text", and "Toolbar Morph". His essay "Invisible Details of Interaction Design" explains why interruptible motion feels natural. His Web Interface Guidelines have a Motion section with numbers, which I use in the rules below. It says interactions should take no more than 200ms, dialogs should scale in from about 0.8 with a fade rather than from 0, and pressed buttons should scale to about 0.96. It also says frequent, low-novelty actions like "Deleting or adding items from a list" should skip extra animation.

Sources: [rauno.me/craft](https://rauno.me/craft), [Invisible Details of Interaction Design](https://rauno.me/craft/interaction-design), [Web Interface Guidelines](https://interfaces.rauno.me), [Rauno on X](https://x.com/raunofreiberg).

#### Emil Kowalski

Emil writes the most practical motion advice I found, and most of the numbers in the rules below come from him. Start with "You Don't Need Animations", then "7 Practical Animation Tips" and "Great Animations". He says UI animations "should generally stay under 300ms", that enter and exit motion should use ease-out, that nothing should scale in from 0 (start at 0.9 or higher), and that keyboard-initiated actions should never animate. animations.dev is his paid course. His open source Sonner (toasts) and Vaul (drawers) are good examples to read the code of.

Sources: [emilkowal.ski](https://emilkowal.ski), [You Don't Need Animations](https://emilkowal.ski/ui/you-dont-need-animations), [7 Practical Animation Tips](https://emilkowal.ski/ui/7-practical-animation-tips), [Great Animations](https://emilkowal.ski/ui/great-animations), [animations.dev](https://animations.dev), [Sonner](https://sonner.emilkowal.ski), [Vaul](https://vaul.emilkowal.ski).

#### Motion examples

Motion is the React animation library that used to be Framer Motion. Its examples page has 526 copyable patterns. The useful categories here are Layout animations, Lists, Loading, and Dialog. Search "Reorder", "Skeleton crossfade", "Stacked notifications", and "Copy Button". Some examples are paid (marked Motion+). The app doesn't use Motion yet, and adding it is a separate decision. Its layout animations and its `reducedMotion="user"` setting would cover two of the rules below without hand-written code.

Sources: [Motion examples](https://motion.dev/examples), [Layout animations docs](https://motion.dev/docs/react-layout-animations), [Reorder docs](https://motion.dev/docs/react-reorder), [Accessibility docs](https://motion.dev/docs/react-accessibility).

#### Apple HIG and WWDC talks

The HIG Motion page is short and mostly says when not to animate. It says "generally avoid adding motion to UI interactions that occur frequently", "Aim for brevity and precision in feedback animations", and "Let people cancel motion." The Accessibility page lists what to do when Reduce Motion is on. That means tightening springs to reduce bounce, replacing x, y, and z movement with fades, and not animating into and out of blurs. The WWDC23 talk "Animate with springs" is the best explanation of spring settings. A bounce of 0 "feels like a smooth, gradual change", about 15% feels "a little more brisk", and 30% starts to feel bouncy. "Designing Fluid Interfaces" from WWDC18 covers interruptible, gesture-driven motion.

Sources: [HIG, Motion](https://developer.apple.com/design/human-interface-guidelines/motion), [HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), [WWDC23, Animate with springs](https://developer.apple.com/videos/play/wwdc2023/10158/), [WWDC18, Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/).

#### Rive

Rive is an editor and runtime for interactive vector animation driven by state machines. Its homepage now pitches it as "agent-native" and has a CLI for coding agents. It's too heavy for UI transitions, which CSS handles. It fits one branded asset with states, like an empty-library illustration or an "Arrange with AI" mark that reacts while working. Browse the community files for "loading", "checkbox", and "toggle".

Sources: [rive.app](https://rive.app), [Rive community](https://rive.app/community).

#### LottieFiles

LottieFiles hosts free Lottie animations and now has a prompt-based generator called Lottie AI. Search "checkmark", "success", and "sparkle". Most community files look like stock art and clash with a plain white, SF Pro app. I'd use it only to study timing for a check draw, then build the real one in SVG and CSS.

Sources: [lottiefiles.com](https://lottiefiles.com), [Checkmark animations](https://lottiefiles.com/free-animations/checkmark).

### Apps with calm motion

#### Linear

![Linear tab bar before and after the 2026 refresh](design-references/motion-linear-tab-bar.png)

Linear is fast, and its motion stays out of the way. The useful part for Save and Plan is the March 2026 refresh post, "A calmer interface for a product in motion". The team dimmed the sidebar "a few notches" so it recedes once you've arrived, shrank the tabs (above, old on top and new below), and softened borders. Their principle is "Don't compete for attention you haven't earned." For Save and Plan, that means the library and week view chrome stay still and quiet, and the thumbnails and cards are the only things that move. Linear uses heavier animation on its marketing pages. Emil Kowalski says he built the one on linear.app/ai to explain a feature in the first viewport. That's a good model for a one-time explainer the first time someone uses "Arrange with AI", not for the app itself.

Sources: [A calmer interface for a product in motion](https://linear.app/now/behind-the-latest-design-refresh), [linear.app/ai](https://linear.app/ai), [You Don't Need Animations](https://emilkowal.ski/ui/you-dont-need-animations), [Linear on YouTube](https://www.youtube.com/@linear).

#### Raycast

![Raycast 2.0 launcher on macOS](design-references/motion-raycast-2.png)

The motion to copy from Raycast is that there isn't any when it opens. Emil Kowalski uses it as his example. "I use Raycast hundreds of times a day. If it animated every time I opened it, it would be very annoying. But there's no animation at all." Raycast 2.0 now renders its UI in a web view, and its May 2026 technical post explains how they keep it from flickering. They keep the window ordered in front but invisible (`alphaValue = 0`), trigger rendering in a `requestAnimationFrame` right before showing, and keep the web view at the expanded size so new areas are already drawn. The post calls flickering when views appear "a common tell in web apps". The Electron version for the save window is to create it once at launch with `show: false`, wait for `ready-to-show`, then show and hide the same window on the hotkey instead of creating a new one.

Sources: [A Technical Deep Dive Into the New Raycast](https://www.raycast.com/blog/a-technical-deep-dive-into-the-new-raycast), [The new Raycast](https://www.raycast.com/blog/the-new-raycast), [Electron BrowserWindow, showing the window gracefully](https://www.electronjs.org/docs/latest/api/browser-window), [Raycast on YouTube](https://www.youtube.com/@raycastapp).

#### Granola

![Granola window with the recording indicator](design-references/motion-granola.jpg)

Granola is an Electron app on the Mac, the same stack as Save and Plan, which makes its engineering blog useful. In "Don't animate height!" (January 2025), Jim Fisher found the app using 60% CPU and 25% GPU because of three small audio bars animated with `transition: height 300ms ease-in-out`. Switching to `transform` dropped the renderer from 15% to 6% CPU. The little pill with bars in the bottom corner of the preview card looks like that indicator. It's a quiet way to say "working" without a spinner. Copy two things. Fill the Today budget bar with `transform: scaleX()`, not `width`. And if "Arrange with AI" needs a working indicator, keep it that small and make sure it stops when the window is hidden.

Sources: [Don't animate height!](https://www.granola.ai/blog/dont-animate-height), [granola.ai](https://www.granola.ai).

#### Family

![Family Values cover image](design-references/motion-family-values.png)

Family is an iOS crypto wallet, and Benji Taylor's essay "Family Values" (July 2024) is the clearest write-up of its motion. Three rules apply here. Each new tray in a sequence has a different height. In his words, "This makes the progression or change unmistakably clear." Trays open over the current screen so you keep your place. And switching tabs moves in the direction of the tab you tapped ("We fly instead of teleport"). In Save and Plan, the "Arrange with AI" preview and the new plan sheet can grow or shrink to fit each step instead of swapping content at a fixed size. Moving to the next or previous week can slide in that direction. Emil Kowalski calls Family's app "a perfect example of a snappy interface" and recreated its drawer on the web. His drawer library Vaul is linked below. The essay has the recordings inline, and the image above is its cover.

Sources: [Family Values by Benji Taylor](https://benji.org/family-values), [family.co](https://family.co), [Benji Taylor on X](https://x.com/benjitaylor), [Great Animations](https://emilkowal.ski/ui/great-animations), [Vaul](https://vaul.emilkowal.ski).

#### Apple Intelligence and Siri

![Siri edge glow on iPhone](design-references/motion-siri-edge-glow.jpg)

![Siri glow around a selected image in macOS 27](design-references/motion-siri-mac-selection.jpg)

![Write with Siri prompt in macOS 27](design-references/motion-write-with-siri-mac.jpg)

This is the reference for the AI moment. Apple described the Siri redesign as "an elegant glowing light that wraps around the edge of the screen when Siri is active" (first image, a frame from Apple's video). On macOS 27, a glowing outline marks the image you've selected for Siri (second image). Write with Siri opens a small translucent prompt card next to the text (third image). The idea to copy is that the glow marks the exact area the AI is working on and disappears when it's done. For "Arrange with AI", put the glow around the week view's day columns while the request runs, then fade it out as the cards move. Apple's glow is multicolor, but Save and Plan should use system blue only, to keep the single-accent rule. With Reduce Motion on, show a still blue border instead of a moving glow.

Sources: [Apple Newsroom, Introducing Apple Intelligence (June 2024)](https://www.apple.com/newsroom/2024/06/introducing-apple-intelligence-for-iphone-ipad-and-mac/), [Siri edge glow video from that release](https://www.apple.com/newsroom/videos/videos-2024/autoplay/2024/apple-intelligence-siri-add-contact/large_2x.mp4), [Apple Intelligence and Siri](https://www.apple.com/apple-intelligence/), [macOS 27](https://www.apple.com/os/macos/), [Mac User Guide, Writing Tools](https://support.apple.com/guide/mac-help/writing-tools-write-improve-summarize-mchldcd6c260/mac).

#### Dia (and Arc)

![Dia new tab with Ask anything field](design-references/motion-dia.png)

Arc is winding down. Its site says "Arc is sunsetting on December 22, 2026" and points people to Dia, so I dropped Arc as a reference. Dia's new tab is one rounded "Ask anything..." field with a small mark above it and nothing else (the still above is a poster frame from a homepage video). It's a calm way to show that AI is there without a chat panel. The library search field could take that cue, with one field and a short placeholder, and no sparkle icons. I only saw the poster frames, not the videos, so watch the homepage clips and trailer before copying any of Dia's transitions.

Sources: [diabrowser.com](https://www.diabrowser.com), [A farewell to Arc](https://arc.net), [Dia on X](https://x.com/diabrowser).

#### Perplexity Comet

![Comet assistant actions over a page](design-references/motion-comet.png)

Perplexity's homepage returned an empty page to curl, so I used the Comet browser page instead. Its demos show the assistant working through a task with a "Pause" control on it. That's the part to copy. AI work that takes a few seconds should be visible and stoppable. For "Arrange with AI", keep a Stop button in place while the glow runs, which also follows the HIG's "Let people cancel motion." The floating action pills in the image (Summarize, Ask, Translate) are a good size reference for a small "Arrange with AI" button over the week view.

Source: [Comet](https://www.perplexity.ai/comet).

#### Things 3

![Things intro video poster](design-references/motion-things.jpg)

Things is the reference for the Today pane. A review quoted on the Things site says "Lovely, unfolding animations keep your place". Cultured Code's OS 26 post says its new buttons "respond to your touch with a subtle glow and scale." I couldn't find an official write-up of the checkbox completion animation, so watch it in the intro video on the Things homepage (the poster is above). My understanding is that the box fills and the row stays in place for a while before it moves to the Logbook, which gives you time to undo a mis-click. I didn't confirm that from an official source, so check it in the app before copying it.

Sources: [Things homepage and intro video](https://culturedcode.com/things/), [Intro video file](https://static.culturedcode.com/things/videos/2026-06-25-meet-things-remastered-2/meettheallnewthings.mp4), [Things for OS 26](https://culturedcode.com/things/blog/2025/09/things-for-os-26/).

### Motion rules for Save and Plan

These are my suggestions, built from the sources above. Each number names where it comes from, and anything without a source is a starting value to tune by eye.

#### Rules for every screen

- Keep interaction animations short. Rauno's guidelines say 200ms at most for interactions to "feel immediate", and Emil says UI animations "should generally stay under 300ms". Aim for 150 to 200ms for small things and stay under 300ms for anything larger.
- Use ease-out for things entering or leaving (Emil). For springs, use a bounce of 0 for anything frequent, since Apple's WWDC23 talk describes that as "a smooth, gradual change". Save a small bounce, around the 15% Apple calls "brisk", for rare moments.
- Don't animate keyboard-driven actions or anything done many times a day (Emil, the HIG, and Rauno all say this). That covers arrow keys in search results, opening the save window, and hover states.
- Animate only `transform` and `opacity`. Emil explains why, and Granola measured the cost of animating `height` in an Electron app.
- Never scale from 0. Start dialogs around 0.8 to 0.9 (Rauno says about 0.8, Emil says 0.9 or higher). Scale pressed buttons to about 0.96 to 0.97 (Rauno and Emil).
- Let people interrupt. Use CSS transitions rather than keyframes for anything that can reverse midway, as Emil recommends. Never block input while something animates (HIG).
- Respect Reduce Motion. The `prefers-reduced-motion` media query follows the macOS setting ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)). When it's on, swap movement for fades, remove bounce and blur, and stop looping effects (HIG Accessibility). If Motion is added, `reducedMotion="user"` does most of this.
- Don't animate the light and dark switch. The app follows the system theme, and Rauno's guidelines say theme switches shouldn't trigger transitions.

#### Save window

Open with no animation. The owner asked for a spring in, but Emil says keyboard-initiated actions should never animate, and Raycast, the closest model, doesn't. Make the open instant instead, with a window that's already rendered and hidden (the Raycast and Electron approach above). The spring goes on the way out. On Enter, draw a check in the footer where "Save ↵" was, then fade the window out while scaling it to about 0.97. Keep the whole close under 300ms. If the hotkey is pressed during the close, cancel it and show the window again.

#### Library

When a new save arrives, show its card right away at the right size with a soft shimmer placeholder, so the grid doesn't jump later. When the thumbnail loads, fade it in over about 200ms. Emil's tip of adding about 2px of blur to a crossfade makes it smoother, but turn the blur off under Reduce Motion (HIG). Stop the shimmer when the window is hidden (Rauno's rule on looping animations), and show a plain gray placeholder under Reduce Motion. For search results, animate the reorder with a layout animation (FLIP, or Motion's `layout`) only once typing pauses, not on every keystroke. Use one quick move with no stagger. Results that enter or leave should only fade, since Rauno lists adding and removing list items as actions to keep plain.

#### Today pane

Clicking the checkbox draws the check stroke (a short SVG stroke animation), then the row fades to the done gray. Keep the row in place rather than removing it, so a mis-click is easy to undo. That matches the Things behavior to verify above. At the same time, the time-budget bar fills to its new value with `transform: scaleX()` and ease-out, about 200 to 300ms. The minutes counter changes without animation. The bar movement is the moment, and the counter just has to be right.

#### Week view

Pressing a card lifts it with a slightly larger scale and a stronger shadow, like Notion Calendar's drag state in the week view section above. The card tracks the pointer directly, with no easing while dragging (HIG Accessibility lists "Tracking animations directly with people's gestures"). Other cards in the target column slide apart to make room with a layout animation. On drop, the card settles into place with a bounce-0 spring. Moving to the next or previous week slides in that direction, like Family's tabs, and becomes a fade under Reduce Motion.

#### Arrange with AI

This is the one place with room for more motion, because it happens maybe once a day and the result needs explaining. While the request runs, show a soft system-blue glow around the day columns, in the spirit of Apple's Siri glow, with a Stop button next to it (Comet's Pause, the HIG's "Let people cancel motion"). When the plan comes back, fade out the glow and move each card to its new day with a layout animation. A short stagger by day, left to right, helps the eye follow the change. Each card's move should stay under 300ms. A first-run explainer, like Linear's marketing animation, could live in the empty state. Under Reduce Motion, replace the glow with a still border and the glide with a crossfade.

#### New plan sheet and settings

The sheet uses the standard macOS sheet animation and nothing extra. If the preview step changes height, let the sheet resize to fit, the way Family's trays change height between steps. Don't animate the CSS `height` of the content to get there (see Granola). Settings gets no custom motion.
