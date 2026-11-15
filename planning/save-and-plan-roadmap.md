# Save and Plan: implementation plan and roadmap

Related design document: [`docs/design.md`](../docs/design.md). That document holds the full requirements (FR-1 to FR-27), non-functional requirements, and system design. This roadmap does not repeat them. It decides the order of work and how each step is checked.

## 1. Status, goal, and success criteria

**Status:** Approved. Phase 1 has no blockers. Phases 2, 3, and 7 have decision gates that must pass first.

**Riskiest assumption:** that a plan actually gets you through your saves. Only real use can show it, so Phase 5 can start as soon as Phase 2 is done, alongside Phases 3 and 4.

**Goal:** a personal Mac app that replaces sending posts to yourself on Messenger. You save links and screenshots quickly, find them by describing what you remember, and spread batches of saves across days with daily reminders.

**Success criteria,** observed after two weeks of real use:

- You no longer send posts to yourself on Messenger.
- A described search finds the intended save in the top 3 results for most attempts.
- You complete more planned items (watched, cooked, tried) than you did from Messenger.
- Reminders arrive on time and you still act on them in week two.

## 2. Scope

**Included:** everything listed under "First version" in `docs/design.md` section 6. That covers link and screenshot saving, extraction, search, the planner with automatic spreading and "Arrange with AI," reminders, mark done with roll-forward, and export.

**Excluded:** iOS, video file storage, logging into platforms inside the app, category-specific features like grocery lists, and other users or accounts.

**Later, not in this roadmap:** Android, cloud sync, browser extension, calendar syncing or export, recurring plans, streaks, voice notes, tags and folders.

## 3. Decisions and rationale

| Decision | Reason | Basis |
|---|---|---|
| Electron app on Mac first, Android later, no iOS | You work on a Mac. Android costs a one-time $25 to publish versus $99 per year for iOS. | User-confirmed |
| Save with a global shortcut and a small save window, paste into the app as backup | Closest to the speed of sending to yourself on Messenger. | User-confirmed |
| Optional quick note on every save | The most reliable description for platforms that expose little, like Facebook. | User-confirmed |
| Screenshot saving in the first version | The most reliable way to save Facebook posts, your original problem. | User-confirmed |
| No video files stored | Expensive, and uses disk space. | User-confirmed |
| Apple on-device model for summaries and tags | Tested on your Mac: accurate tags in about 3 seconds, free. | User-confirmed |
| Apple Vision for reading text in images | Tested: got key text right. Apple's model alone invented text. | User-confirmed |
| Gemini for search embeddings and image descriptions | Tested: Apple's embeddings had very thin margins, and its image descriptions were vague. | User-confirmed |
| Local storage now, cloud (likely Convex) later | Simpler and free for one device. | User-confirmed |
| Planner spreads automatically, you drag to adjust, plus "Arrange with AI" using Apple's model | Fast for many items, with AI for instructions like "easy meals on weekdays." | User-confirmed |
| Planner works for any save, not just tutorials | You want to plan recipes and other content, not only videos. | User-confirmed |
| No calendar sync, recurring plans, or streaks in the first version | Each adds a lot of work or depends on how you actually use plans. | User-confirmed |
| Electron with React, TypeScript, and electron-vite | Common, well-supported setup for your skills. | User-confirmed |
| SQLite through better-sqlite3, keyword search with FTS5 | Reliable local database with built-in keyword search. | User-confirmed |
| Search compares embeddings directly, no vector index | Milliseconds for one person's library. sqlite-vec if it slows down. | User-confirmed |
| Background work runs from a job table | Processing resumes after a restart. | User-confirmed |
| Shortcut is Ctrl+Option+S | Cmd+Shift+S would take "Save As" away from every other app. | User-confirmed |
| Default reminder time 9:00 AM, changeable per plan | A common morning time. | User-confirmed |
| App starts at login and lives in the menu bar | Required for reminders to fire with the window closed. | User-confirmed |
| Missed reminders show once on wake | A sleeping Mac would otherwise skip the day. | User-confirmed |
| Unknown video length counts as 15 minutes in time-based plans | A neutral estimate. | User-confirmed |
| Gemini key stored in the macOS Keychain | Keeps the key out of plain files. | User-confirmed |
| Done is a checkbox for every kind of save, and unfinished items roll forward | Same for videos, recipes, and anything else. Keeps a missed day from piling up. | User-confirmed |
| Export of the library | Local storage has no automatic backup. | User-confirmed |
| One main screen: today's plan strip above the library and search | Saving, finding, and planning matter equally. Planning sets the app apart but never hides the saves. | User-confirmed |
| Non-functional targets in `docs/design.md` section 9 | Set for a personal app on your Mac. | User-confirmed |

## 4. Implementation plan

### User flows

The four flows (save a link, save a screenshot, find a save, plan a week) are defined step by step in `docs/design.md` section 7.

### Edge cases

- **Clipboard has no URL** when the shortcut is pressed: open the save window with an empty link field focused.
- **Duplicate link:** show the existing save instead of creating a second one. Treat links as duplicates after removing tracking parameters like `utm_*` and `fbclid`.
- **Shortcut already taken** by another app: registration fails. Show a message and let you pick another shortcut in settings.
- **Link points nowhere useful,** like a Facebook login page: keep the save as partial with the link and note, and suggest adding a screenshot.
- **No internet:** saving, browsing, planning, and reminders still work. Processing waits. Search falls back to keywords.
- **Gemini key missing or invalid:** skip Gemini steps, mark saves as partial, and show a notice in settings.
- **Apple model unavailable** (Apple Intelligence off, or the model downloading): skip summaries and tags, retry later.
- **Mac asleep at reminder time:** show the missed reminder once on wake.
- **Plan has more items than days:** put several items per day. Fewer items than days leaves some days empty.
- **AI arrangement invalid** (missing items, made-up IDs, dates outside the plan): reject it and keep the automatic spread.
- **Save deleted while in a plan:** remove it from all plans.

### Technical approach

The architecture, components, processing pipeline, search method, planner algorithm, and data model are in `docs/design.md` sections 10 and 11. Key points for building:

- All database and file access lives in the Electron main process. Windows talk to it through a small typed set of IPC calls.
- Background work runs from a job table, so it survives restarts. Each save runs these steps: extract, read text, describe image, summarize and tag, embed.
- Each platform extractor and each AI provider sits behind a small interface, so one can be replaced without touching the others.

### Reuse of existing code

None. This is a new project with no code yet.

### Validation approach

- Each phase ends with acceptance checks you can run by hand on your Mac.
- Logic with clear inputs and outputs gets automated tests: link normalization and platform detection, the planner's spreading and roll-forward, search result merging, and validation of AI arrangements.
- Decision gates are small experiments with a stated pass condition, run before the phase that depends on them.

## 5. Phase-by-phase roadmap

### Phase 1: save a link and see it in a list

**Outcome:** you can press a shortcut anywhere, save a link with a note, and see it in the main window after restarting the app.

**Prerequisites:** none.

**Work:**

- [x] Create the Electron, React, and TypeScript project with electron-vite in this repository.
- [x] Add SQLite with better-sqlite3 and create the `saves` table from the data model, with UUID IDs and timestamps.
- [x] Register the global shortcut, Ctrl+Option+S. On press, read the clipboard and open the save window (FR-1).
- [x] Build the save window: link field filled from the clipboard, note field, Enter saves, Escape closes (FR-2).
- [x] Normalize links and detect duplicates (FR-5).
- [x] Build the main window library: newest first, showing link, platform guessed from the domain, note, and date. Leave room at the top for the plan strip added in Phase 5.
- [x] Open the original link in the default browser on click.
- [x] Add pasting a link into the main window (FR-3).
- [x] Handle a shortcut that fails to register.
- [x] Unit tests for link normalization and platform detection.
- [x] Measure the save window's speed. On 2026-11-15 the installed app logged 58, 17, 29, 22, 21 and 19 ms, all under 300 ms.

**Acceptance checks:**

- With another app focused, pressing the shortcut shows the save window within 300 ms, with the copied link filled in.
- Typing a note and pressing Enter closes the window, and the save appears at the top of the list.
- Quitting and reopening the app keeps the save.
- Saving the same link again, with or without `?utm_source=...`, shows the existing save.
- Clicking a save opens the original post in your browser.
- Force-quitting the app right after pressing Enter leaves the library readable, with that save either fully there or absent.

### Phase 2: pull in details and save screenshots

**Outcome:** saves fill in their title, author, thumbnail, and caption on their own, YouTube saves include length and transcript when available, and you can save screenshots.

**Prerequisites:** Phase 1. Decision gate A.

**Decision gate A, real link test:** take 3 to 5 real links you saved recently (Facebook, Instagram, YouTube, Pinterest) and record what each returns without logging in: title, description, image, author, and for YouTube, length and transcript. **Pass:** YouTube returns title, channel, thumbnail, and length for every test link. The results decide which extractors get built and how strongly the app suggests screenshots per platform. Facebook returning nothing does not fail the gate. It confirms screenshots carry that platform. **On a fail:** get a free YouTube Data API key and rerun the YouTube links. If length still fails, build Phase 2 without it, and time-based plans use the 15 minute estimate.

**Gate A result, 2026-11-15: passed.** Tested without logging in, from the owner's Mac, on six real saves plus one public YouTube video.

| Link | What came back |
|---|---|
| YouTube video | Title, channel, and thumbnail from the public oEmbed endpoint. Length from `lengthSeconds` on the watch page. Caption tracks are listed, but downloading them returns an empty body. |
| YouTube home page (not a video) | Nothing video-specific. Handled by the generic extractor. |
| Facebook photo post | With the user agent `Twitterbot/1.0`: title ("Rebengga - Ok lang yan…"), post text, and image. With a browser user agent: the post text only. |
| Instagram reel | Redirects to the login page with any user agent. Nothing. |
| Pinterest pin | Title, description, and image with either user agent. |
| TikTok video | With `Twitterbot/1.0`: the account name inside the title ("TikTok · jeoleeverse") and the image. With a browser user agent: nothing. The oEmbed endpoint returned no title or author. |
| Web page (marwieang.com) | Title from `<title>`, description. No image. |

What this decides:

- One generic extractor fetches every non-YouTube link once with `Twitterbot/1.0` and reads its preview tags. Facebook, Pinterest, and TikTok need no extractor of their own.
- The YouTube extractor uses oEmbed and the watch page. No API key is needed.
- Transcripts are not fetched in Phase 2. The only working method relies on YouTube's private player API, which breaks often. Revisit in Phase 3, where summaries use them.
- Instagram saves end as partial, and the app strongly suggests a screenshot for them. Facebook saves usually fill in, so no suggestion.

  Changed during the build, on the owner's request for one-click Instagram saves: Instagram answers Facebook's crawler (`facebookexternalhit/1.1`) with the post's picture, caption, and author, but only for `/reel/<code>/` and `/p/<code>/` links. The app rewrites every Instagram post link to that form. Web pages whose fetch finds no picture, such as bot-checked Dribbble pages or sites with no preview image, are loaded in a hidden browser window for their tags or a page screenshot.

**Work:**

- [x] Add the `jobs` table and a background queue that runs steps in order, retries with increasing delays, and survives restarts (FR-6, FR-11).
- [x] Detect every platform in FR-7 from the link, replacing the Phase 1 guess (FR-7). Done in Phase 1.
- [x] Generic extractor: read a page's preview tags for title, description, image, and author (FR-8).
- [x] YouTube extractor: title, channel, thumbnail, and length through oEmbed and the watch page (FR-9). Transcripts move to Phase 3 (see the gate A result).
- [x] Save thumbnails to the app's data folder.
- [x] Show a processing state, then ready or partial, with a retry action for partial saves.
- [x] Screenshot saving: drag onto the main window or paste into the save window, with an optional link and note (FR-4).
- [x] Show thumbnail, title, and author in the list.

**Acceptance checks:**

- A saved YouTube link shows its real title, channel, thumbnail, and length within 30 seconds.
- A link that returns nothing useful ends as partial and keeps your link and note.
- Quitting the app during processing and reopening it finishes the processing.
- A dragged-in screenshot appears in the list with its image.

**Phase 2 result, 2026-11-15: accepted by the owner.** Checked in the running app: YouTube fills in title, channel, thumbnail, and length within seconds, Instagram reels get picture, caption, and author, web pages get a picture from their tags or a page screenshot, and Retry reruns a partial save. Not run by hand: quitting during processing with Wi-Fi off, dragging in a screenshot, and the network-traffic check. Automated tests cover the restart and screenshot paths.

### Phase 3: understand saves with AI

**Outcome:** every save gets a summary, tags, text read from images, and a description of its image, all stored for search.

**Prerequisites:** Phase 2. Decision gate B.

**Decision gate B, Gemini setup:** confirm the current Gemini embedding and image models and their free-tier limits, and get an API key. **Pass:** the key works, and one embedding call plus one image description call succeed from a test script. **On a fail:** build Phase 3 with Apple's summaries and Vision text reading only, mark Gemini steps as partial, and decide with you on another embedding provider before Phase 4.

**Work:**

- [x] Settings screen to enter the Gemini key, stored in the Keychain.
- [x] Swift helper that runs Apple Vision text reading on an image and prints JSON. Bundle it with the app (FR-10).
- [x] Start `fm serve` from the app when needed and call it for summaries and tags (FR-12).
- [x] Gemini image descriptions for screenshots and thumbnails (FR-10).
- [x] Handle a missing key and an unavailable Apple model as described in the edge cases. The Apple half is done: an unavailable model retries, then leaves the save partial with everything else kept.
- [x] Decide how to get YouTube transcripts for summaries, or summarize from title and description only. Decided: summaries use the title, channel, and the description from the watch page. Transcripts stay out, since the only working method uses YouTube's private player API.

**Acceptance checks:**

- A saved screenshot of a post gets its visible text extracted, and a description that names what the post is about.
- A saved YouTube video gets a one-sentence summary and relevant tags.
- With the Gemini key removed, saves still complete as partial, and adding the key back and retrying fills in the missing parts.
- Searching the app's data folder for the Gemini key finds nothing.
- Watching network traffic while saving a screenshot shows calls only to the platform's site and Gemini.

**Gate B result, 2026-11-15:** pass, with a free-tier key. Chosen models: `gemini-embedding-2` for search (3,072 numbers per embedding, about 0.5 s) and `gemini-3.5-flash` for image descriptions (about 11 s, two sentences as asked). `gemini-embedding-001` and `gemini-2.5-flash` also worked, but 2.5's description ran past two sentences into bullet points. Free-tier rate limits still need reading off Google's pricing page. Free-tier content may be used by Google to improve its products, and turning on billing stops that.

**Gemini result, 2026-11-15:** checked in the running app. A pasted screenshot of the app's own Home screen got the description "This screenshot shows the dark-mode interface of a link-saving tool featuring a "Just saved" section and collections organized by source platform…". With the key removed, a new screenshot ended partial. A fake key saved in Settings was not found anywhere in the data folder, only its encrypted form. Not checked by hand: network traffic while saving.

**Local AI result, 2026-11-15:** checked in the running app on 14 real saves. Every save got its image text read and a summary with tags, including a pasted screenshot of an article ("An article discusses the importance of craft and context in app design before launching new apps."). Summaries are good. Tags sometimes include a stray word, such as "diaper" on a design article. Not run by hand: turning Apple Intelligence off. Automated tests cover that path. The Gemini items wait on gate B.

### Phase 4: find saves by describing them

**Outcome:** you type what you remember and get the right save near the top.

**Prerequisites:** Phase 3.

**Work:**

- [x] Build each save's search text from note, title, caption, summary, tags, extracted text, and image description.
- [x] Store a Gemini embedding per save, and re-embed when the note changes (FR-13).
- [x] Add the FTS5 keyword index.
- [x] Search: embed the query, compare against all saves, merge with keyword results, boost exact keyword hits (FR-14).
- [x] Fall back to keyword-only search when offline (FR-15).
- [x] Filters for platform, done or not done, and planned or not planned (FR-16). Planned and Not planned arrived with Phase 5a.
- [x] Unit tests for result merging.

**Acceptance checks:**

- With at least 20 real saves, "subtitles that highlight words while someone talks" finds a save noted "captions follow the speaker" in the top 3.
- Typing an exact tool name from a note returns that save first.
- With Wi-Fi off, search still returns keyword matches.
- Results appear within 500 ms after the query embedding returns.

**Keyword search result, 2026-11-15:** checked in the running app on 14 real saves. Typing "rick" on Home and pressing Enter opens All saves with Rick Astley's video as the only result. "semis", a word found only in a screenshot's image text, finds that save. Keyword search over 5,000 saves takes under 100 ms in the tests. The owner checked the Done filter with a query and Escape clearing the field by hand. Embeddings, merged search and the offline fallback wait on gate B.

**Search by meaning result, 2026-11-15:** checked in the running app on 20 real saves with `gemini-embedding-2`. "subtitles that highlight words while someone talks" puts a CapCut captions video first, though its note says only "captions cap cut tutorial". `rick` puts Rick Astley first. With Wi-Fi off, `rick` still finds it through keywords. Ranking takes under 1 ms after the query embedding returns. The first version returned 19 of 20 saves for any query, so saves found only by meaning now need a cosine similarity of 0.6. On five real queries the right saves scored 0.63 to 0.71, and "pasta recipe", which has no right answer, topped out at 0.56 and now shows "No saves match". Saving a Gemini key reruns every save that was processed without one. The query embedding gives up after 3 s and keyword results show instead.

### Phase 5: plan saves across days

**Outcome:** you pick saves, choose dates, and get a day-by-day plan you can adjust, finish, and fall behind on without breaking it.

**Prerequisites:** Phase 2. Phase 4 helps for finding saves but is not required.

**Work:**

- [x] Add the `plans` and `plan_items` tables.
- [x] ~~Add today's plan strip above the library~~ Replaced by the design doc's 2026-11-15 layout: a Today screen, a Today bar along the bottom of Home, and "Plan these" when no plan is running.
- [x] Select saves in the library and create a plan with a name, start date, and end date (FR-17).
- [x] Spread by count, or by time when a daily minutes budget is set, using 15 minutes for unknown lengths (FR-18).
- [x] Week view with drag between days and reordering within a day (FR-19). Built in Phase 5b, with a "Not planned yet" shelf to drag saves in and out of a plan, and a card menu with "Move to" and "Remove from plan".
- [x] Mark items done. Roll unfinished past items forward (FR-21).
- [x] Allow a save in several plans (FR-22).
- [x] Remove deleted saves from plans (FR-27). The database drops a deleted save's plan items. Delete arrived with the save detail page, along with its image files.
- [x] Unit tests for spreading by count, spreading by time, and roll-forward.

**Acceptance checks:**

- Planning 7 recipes over 7 days gives one per day.
- Planning 6 videos with a 45 minute daily budget never puts more than 45 minutes on a day, except a single video longer than the budget.
- Dragging an item to another day keeps it there after restarting.
- An item not marked done yesterday appears today.
- Opening the main window during a plan shows today's items above the library. With no plan running, it shows the "Plan these" button.

**Phase 5a result, 2026-11-15:** checked in the running app on real saves. Four saves picked with the check circle and plain clicks showed "4 selected · about 25 min". Spread evenly over 7 days, the preview put one on each of four separate days. With 45 minutes a day, all 25 minutes went on the first day. Creating the plan opened Today with a budget bar, and checking Rick Astley moved it to "4 of 45 min" and the sidebar to "3 left". An item moved to yesterday in the database came back at the end of today, tagged "from Sat". Home's bar read "Nothing planned" with "Plan these" before the plan, and "Today · 0 of 4 done · 45 min left" during it. The test plan was deleted afterward. The 7-recipes and 6-videos checks are covered by unit tests rather than by hand. The week view, dragging and the restart check wait for Phase 5b.

**Phase 5b result, 2026-11-15:** checked in the running app. A plan row in the sidebar opens its week, with day headers like "about 18 / 45" and today's date in the accent color. The owner dragged cards between days, reordered within a day, dragged saves in from the shelf and back, moved a card with the keyboard, and used "Remove from plan". The moves were still there after quitting and starting the app again. "Move to" in the card's native menu moved a card to Monday. The test plan was deleted afterward.

### Phase 6: daily reminders

**Outcome:** each day a notification tells you what's planned, even with the app window closed.

**Prerequisites:** Phase 5.

**Work:**

- [x] Menu bar icon. Closing the main window keeps the app running (FR-25).
- [x] Start at login.
- [x] Reminder time per plan, defaulting to 9:00 AM (FR-23).
- [x] Scheduler that checks each minute, shows a notification listing the day's items, and opens that day when clicked (FR-24).
- [x] Show missed reminders once on wake.

**Acceptance checks:**

- With the window closed, a reminder set two minutes ahead shows a notification on time.
- Clicking the notification opens the app on that day's items.
- After restarting the Mac, the app is running in the menu bar.
- A reminder due while the Mac slept shows once after waking.

**Phase 6 result, 2026-11-15:** checked in the signed installed app. A reminder set a few minutes ahead showed a notification with the window closed, and clicking it opened Today. The Dock icon went away when the window closed, and the menu bar menu worked. Changing the time in the week view re-armed the reminder for the same day. macOS hides banners while the window is in front, so the check needs the window closed. Notifications need a signed app, so an unsigned dev run shows nothing. Idle memory with the window closed, in the menu bar, was 153 MB across four processes (`ps` resident size). The owner also confirmed the app starts at login after a restart and shows a reminder missed during sleep once on wake.

### Phase 7: arrange plans with AI

**Outcome:** you describe how you want a plan, and the app arranges it, still editable by dragging.

**Prerequisites:** Phase 5. Decision gate D.

**Decision gate D, Apple model arranging test:** give Apple's model 7 sample recipes with notes and the instruction "easy meals on weekdays, the long one on Sunday," with a schema requiring a day for each item. Run it 5 times. **Pass:** at least 4 of 5 answers include every item exactly once and follow the instruction. If it fails, record the result and decide between Gemini for this feature or dropping it from the first version.

**Gate D result, 2026-11-15:** fail. `scripts/gate-d.mjs` sends the 7 recipes through `fm serve` with a schema that has one required field per recipe, each limited to the plan's 7 dates, so every answer holds each item exactly once on a real day. The roadmap's example passed 5 of 5, but all five answers were the same and followed the listed order. With the recipes shuffled on each run, it passed 0 of 5, because the model gives days in the schema's field order and ignores the recipes. With the fields shuffled to match the list, it passed 2 of 5. Asking for "easy" or "long" before each day passed 1 of 5. Answers took 2 to 5 s. The model mostly labeled the long recipes correctly when asked, then still placed them by position.

**Gate D with Gemini, 2026-11-15:** pass with `gemini-2.5-flash`, 5 of 5 with the recipes shuffled on each run. The answers varied, and every one put the short ribs on Sunday, the lasagna on Saturday, and only meals of 30 minutes or less on weekdays. Each took about 5.5 s. `gemini-3.5-flash` passed the 2 runs that got through and then hit the free tier's limit for text models: 5 requests a minute and 20 a day, a limit image descriptions use too. Embedding models can't arrange, since they return numbers and no text.

**Work:**

- [x] "Arrange with AI" button and instruction field on the plan.
- [x] Send items (title, note, length) and the instruction with a schema. Apply valid answers (FR-20).
- [x] Validate answers: every item exactly once, real IDs, dates inside the plan. Leave the plan unchanged otherwise.
- [x] Unit tests for answer validation.

**Result, 2026-11-15:** accepted in the dev app. The pill on the week view sends the plan's unfinished items to `gemini-2.5-flash` under short keys, so Gemini never sees an ID or URL. With 5 saves and "short ones on weekdays, the long one on Sunday," the long video landed on Sunday. A card dragged afterward moved, and Undo put every item back. With Wi-Fi off the plan stayed the same and "Couldn't reach Gemini" showed. Stop cancels a running request without changing the plan.

**Acceptance checks:**

- The gate D example produces an arrangement that follows the instruction.
- An invalid answer leaves the plan unchanged with a short message.
- Items can still be dragged after the AI arranges them.

### Phase 8: export and two-week trial

**Outcome:** your library can be backed up, and you have real evidence about whether the app works.

**Prerequisites:** Phases 1 to 6. Phase 7 if it passed its gate.

**Work:**

- [x] Export the database and screenshots to a folder you choose (FR-26).
- [x] Check the non-functional targets in `docs/design.md` section 9: save window speed, search speed, idle memory, Gemini cost.
- [ ] Use the app for two weeks instead of Messenger. Started 2026-11-15, ends 2026-11-29.

**Result, 2026-11-15:** export and targets accepted.
- **Export:** "Export library…" in the menu bar writes `Save and Plan export <date> <time>` to the folder you pick. The folder holds `library.db`, `screenshots/`, `thumbnails/`, and a `README.txt` with the restore steps. The Gemini key is left out, because it's encrypted with this Mac's Keychain. A dev export held all 20 saves and 23 images with no key rows, and the owner exported the real library from the installed app. A unit test restores an export into an empty folder and finds every save, plan item, and image.
- **Save window:** 17 to 58 ms over 6 presses in the installed app. Target: 300 ms.
- **Search:** over 5,000 saves, the keyword search must finish within 100 ms and the embedding ranking within 200 ms. Phase 4 measured the ranking at about 25 ms. Target: 500 ms. The installed app has no Gemini key yet, so its searches used keywords and logged no ranking time.
- **Idle memory:** 235 MB footprint across 6 processes with the main window closed, measured with `node scripts/memory.mjs`. Resident size read 224 to 391 MB, because it counts the shared Electron framework once per process. Footprint is what Activity Monitor shows. Target: 300 MB.
- **Gemini cost:** $0 on the free tier. The key's busiest day was 2026-11-14 (UTC-8), with 298 requests, mostly gate D probes and dev testing. About 35 of them hit the free tier's 429 limit.
- **Install:** the installed app ran migration 8 on the real library at first launch. The library was backed up beforehand to `~/Desktop/Save and Plan backup 2026-11-15`.

**Acceptance checks:**

- An exported folder contains the database and all screenshots, and copying it into a fresh install restores the library.
- Idle memory in the menu bar is under 300 MB.
- Gemini's usage page shows under $1 for the trial month at your real saving rate.
- After two weeks, the success criteria in section 1 are answered yes or no, with notes.

### Requirement traceability

| Requirements | Phase |
|---|---|
| FR-1, FR-2, FR-3, FR-5 | 1 |
| FR-4, FR-6, FR-7, FR-8, FR-9, FR-11 | 2 |
| FR-10, FR-12 | 3 |
| FR-13, FR-14, FR-15, FR-16 | 4 |
| FR-17, FR-18, FR-19, FR-21, FR-22, FR-27 | 5 |
| FR-23, FR-24, FR-25 | 6 |
| FR-20 | 7 |
| FR-26, non-functional requirements | 8 |

FR-7 (platform detection) starts in Phase 1 from the domain and is completed in Phase 2.

## 6. Dependencies, remaining uncertainties, and next step

### Order

Phase 1, then 2, then 3, then 4. Phase 5 can start after Phase 2. Phase 6 follows 5, and Phase 7 follows 5. Phase 8 comes last.

### Work that can run in parallel

- Decision gates A, B, and D can run any time before their phases, alongside Phase 1. Gate C was removed when the main screen was decided.
- The Swift Vision helper in Phase 3 depends on nothing in the app and can be built during Phase 2.
- Phase 5 can be built alongside Phases 3 and 4 once Phase 2 is done.

**Shared contracts** that parallel work must agree on first: the database schema in `docs/design.md` section 11, the job step interface, and the IPC calls between the main process and windows.

### Remaining uncertainties

- What Facebook and Instagram links return (gate A).
- How to get YouTube length and transcripts reliably (gate A).
- Which Gemini models to use, and their limits (gate B).
- Whether a plan actually gets you through your saves (the two-week trial in Phase 8).

### Next step

Start Phase 1 with `writing-plans`, and run gate A with 3 to 5 of your real saved links at the same time.

## Changes

- 2026-11-14: Brought in line with the approved design. Every decision in section 3 is now user-confirmed. The shortcut changed to Ctrl+Option+S. Gate C was removed, because the main screen was decided: today's plan strip above the library. Phase 5 adds the strip. Acceptance checks were added for data safety, key storage, privacy, and Gemini cost. Gates A and B got fallbacks, and FR-1, FR-2, and FR-7 got work items naming them. The riskiest assumption is now named in section 1.
- 2026-11-14: Phase 1 built. Platform detection for all of FR-7 shipped in Phase 1, so that Phase 2 item is ticked. `saves` gained a `normalized_url` column as the duplicate key. New saves are `ready` until Phase 2 adds processing, so Phase 2 must decide what to do with saves made before it. One Phase 1 item stays open: a recorded speed number for the save window.
- 2026-11-15: Gate A passed and its results are recorded under Phase 2. A `Twitterbot/1.0` user agent gets preview tags from Facebook and TikTok, so one generic extractor covers every non-YouTube platform. Instagram returns nothing without logging in. YouTube transcripts moved to Phase 3.
