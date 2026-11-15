# Save and Plan: design document

Status: approved
Path: full
Last updated: 2026-11-15
Owner: Jhon Josua Gono

Each decision is marked **Decided** (the owner chose it), **Default** (proposed, change it freely), or **Open** (not settled).

## 1. Summary

A personal Mac app for saving links from social media and YouTube, plus screenshots, then planning when to get to them. You save things as you find them. Later you pick a batch, like ten recipes or eight tutorials, and the app spreads them across days and reminds you each day. You can also find any save by describing what you remember.

It replaces the habit of sending posts to yourself on Messenger, where they pile up and can't be searched.

"Save and Plan" is a working title, to be renamed any time before sharing. **Decided**

## 2. Problem

You save Facebook posts and reels, YouTube tutorials, and similar content by sending them to your own Messenger chat. Two things go wrong:

1. **You can't find them again.** Messenger search doesn't look inside shared posts, and some turn into a blank "Click to see post" card. Finding one means scrolling and guessing.
2. **You don't get to them.** Saved tutorials and recipes pile up and never get watched or cooked, because nothing turns "saved" into "scheduled."

Both problems matter equally, and the app has to solve both. Planning is what sets it apart: many apps solve finding, few turn saves into a plan.

## 3. Users

You, for now. The app is built to test whether it fixes your own problem. **Decided**

Other users, accounts, and a business model are left out. **Decided**

## 4. How we got here

| Idea | Why it was set aside |
|---|---|
| Virtual try-on (paste an outfit and your photo, see yourself in it) | Google's try-on, ChatGPT, and several paid apps already do this. |
| Facebook-only saving with automatic content fetching | Facebook blocks outside apps from reading posts: login walls, no public API, active scraper blocking, and terms of service. |
| Screen-recording reels into the app | Too much effort per save, expensive to store, and uses storage people don't have. |
| Design reference library with an MCP server for Cursor | Mobbin and Refero MCP servers plus Claude Code already cover your need. |
| Mobile app first | Desktop first. Android later, since Google charges a one-time $25 versus Apple's $99 per year. |

## 5. Competition

Checked on 2026-11-14.

| Product | What it does | How this app differs | Read from |
|---|---|---|---|
| CREOS | Mac app, local SQLite library, Chrome extension auto-captures Instagram, X, Pinterest, and YouTube saves. On-device text reading and transcription, a 3D topic map, a whiteboard, creator tools (scripts, teleprompter), and an MCP connector. | Aimed at creators making posts. No planner for getting through saves. Facebook isn't mentioned. | [trycreos.com](https://www.trycreos.com/) |
| Edicek | Mac, iPhone, iPad, web, and extensions. Saves with notes, transcribes YouTube and TikTok, searches by meaning. | A collecting and search tool. No day-by-day planning found. No Android mentioned. | [edicek.com](https://edicek.com/) |
| Findy | Bulk-imports Instagram, TikTok, and Reddit saves. Searches by meaning, including image descriptions. MCP access. | Import and search only. | [findy.so](https://findy.so/) |
| SavedIt | iPhone and Android share menu saving, search by meaning. About $40 per year. | No planner found. | [saveditapp.com](https://saveditapp.com/) |
| Dewey, Karakeep, mymind, Raindrop | General save-and-search tools, some with AI tags and search by meaning. | General bookmarking. | General web search, not each product's own site |
| ReciMe | Saves recipes from social media, with meal planning and grocery lists. | Recipes only. This app stays generic. | Not checked. Named from memory. |

**Takeaway:** "save and search" is crowded. "Save, then plan when to get to it, with reminders" for any kind of content looks uncovered. Recheck that claim, and the two unchecked rows, before treating it as fact.

## 6. Scope

### First version

- Save links with a global keyboard shortcut and a quick note. **Decided**
- Save screenshots by drag and drop or paste, with or without a link. **Decided**
- Pull in what each platform exposes: title, caption, author, thumbnail, YouTube transcript and length. **Decided**
- Search by describing what you remember. **Decided**
- Planner: pick saves and a date range, spread them automatically, drag to adjust. **Decided**
- "Arrange with AI": describe how you want the plan, and Gemini 2.5 Flash arranges it. **Decided**
- Daily reminders as Mac notifications. **Decided**
- Mark saves as done, and skipped items roll forward. **Decided**
- Export the library for backup. **Decided**

### Later

- Android app: after the Mac version proves useful. **Decided**
- Cloud storage and sync, likely with Convex: only needed once a second device exists. **Decided**
- Browser extension: the shortcut covers saving for now. **Decided**
- Calendar syncing or calendar file export: adds a lot of work before the planner is proven. **Decided**
- Recurring plans: depends on how you actually use plans. **Decided**
- Streaks: depends on whether reminders alone are enough. **Decided**
- Voice notes: returns with Android, where speaking is easier than typing. **Decided**
- Tags you type yourself: search and plans may make them unnecessary. **Decided** Folders were in this line until 2026-11-15, when real use showed that grouping by platform wasn't enough. See [the folders spec](superpowers/specs/2026-11-15-folders.md).

### Out of scope

- iOS app: Apple's $99 per year for a personal app.
- Storing video files: expensive, and uses disk space.
- Logging into Facebook or other platforms inside the app: against their terms, and breaks often.
- Category-specific features like ingredient or grocery lists: the planner stays generic.
- Other users, accounts, sharing, or payments: the app is for you.

## 7. Main flows

### Save a link

1. You copy a link anywhere on your Mac.
2. You press the global shortcut, Ctrl+Option+S. **Decided.** Cmd+Shift+S was rejected because it takes "Save As" away from every other app.
3. A small save window appears with the link already filled in from the clipboard.
4. You type an optional note, like "try this pasta" or "AI captions tool," and press Enter.
5. The window closes right away. The app processes the save in the background.

### Save a screenshot

1. You drag a screenshot onto the app, or paste one into the save window.
2. You optionally add the post's link and a note.
3. The app reads text from the image and asks Gemini for a short description, both in the background.

### Find a save

1. You open the app and type what you remember, like "subtitles that highlight words as someone talks."
2. Results show thumbnail, note, platform, and save date, best match first.
3. Clicking a result opens the original post in your browser.

### Plan a week

1. You select several saves, like seven recipes.
2. You pick a date range and, optionally, how much per day ("one per day" or "45 minutes per day").
3. The app spreads them across the days. Videos are balanced by length where known.
4. You drag items between days to adjust, or press "Arrange with AI" and type an instruction like "easy meals on weekdays, the long one on Sunday."
5. Each day at your chosen time, a notification lists what's planned. Clicking it opens the plan.
6. You mark items done. Anything not done rolls forward to the next day of the plan.

## 8. Functional requirements

### Saving

- **FR-1:** A global shortcut opens the save window from any app, with the clipboard link filled in if the clipboard contains a URL.
- **FR-2:** The save window accepts an optional note and saves on Enter.
- **FR-3:** The main window also accepts pasted links.
- **FR-4:** Screenshots can be added by drag and drop or paste, alone or with a link.
- **FR-5:** Saving the same link twice shows the existing save instead of creating a duplicate.
- **FR-6:** Saving never waits on network or AI processing. Processing happens in the background, and the save shows a "processing" state until done.

### Content extraction

- **FR-7:** The app identifies the platform from the link: YouTube, Facebook, Instagram, TikTok, X, Reddit, Pinterest, or other.
- **FR-8:** For every link, the app tries to read the page's preview data: title, description, image, and author.
- **FR-9:** For YouTube, the app gets the title, channel, thumbnail, length, and transcript when available.
- **FR-10:** For screenshots, the app extracts text with Apple's Vision framework and gets a short description from Gemini.
- **FR-11:** If extraction fails, the save is kept with whatever exists (link, note, screenshot) and marked as partial. Partial saves can be retried.

### Understanding and search

- **FR-12:** Apple's on-device model generates a one-sentence summary and up to six tags for each save, from the note, captions, and transcript.
- **FR-13:** Each save gets a search embedding from Gemini, built from the note, title, caption, summary, tags, and extracted text.
- **FR-14:** Search combines meaning-based matches with exact keyword matches, so a tool name typed exactly is always found.
- **FR-15:** If Gemini is unreachable, search falls back to keyword matching.
- **FR-16:** The library can be filtered by platform, by done or not done, and by "planned" or "not planned."

### Planner

- **FR-17:** You can create a plan from selected saves with a name, start date, and end date.
- **FR-18:** Automatic spreading distributes items evenly across days, or by total video length per day when a daily time budget is set.
- **FR-19:** Items can be dragged between days and reordered within a day.
- **FR-20:** "Arrange with AI" sends the plan's unfinished items (title, note, length) and your instruction to Gemini 2.5 Flash and applies its arrangement. An answer that misses an item or uses a day outside the plan changes nothing. Undo puts the plan back, and you can still drag items afterward.
- **FR-21:** Items can be marked done with a checkbox, the same for every kind of save. **Decided.** Unfinished items from past days roll forward to the next day in the plan, or to a new day after the plan's end.
- **FR-22:** A save can be in more than one plan.

### Reminders

- **FR-23:** Each plan has a daily reminder time, 9:00 AM unless changed. **Decided**
- **FR-24:** At that time, a Mac notification lists that day's items. Clicking it opens the day in the app.
- **FR-25:** The app starts at login and runs in the menu bar so reminders fire even when its window is closed. **Decided**

### Data

- **FR-26:** Export writes the whole library (database and screenshots) to a folder or zip you choose. Since 2026-11-15, Settings can also import an export, adding the saves that aren't already here ([spec](superpowers/specs/2026-11-15-settings-redesign.md)).
- **FR-27:** Deleting a save removes it from all plans and deletes its files.

## 9. Non-functional requirements

Every target here is **Decided**, set for a personal app on your Mac.

| Area | Requirement |
|---|---|
| Speed of saving | The save window appears within 300 ms of pressing the shortcut. Saving returns you to your work within 1 second. |
| Speed of search | Results appear within 500 ms for a library of 5,000 saves, excluding the network call for the query's embedding. |
| Background processing | A typical link is fully processed within 30 seconds. |
| Cost | Under $1 per month in Gemini usage at about 10 saves per day. Apple's AI costs nothing. |
| Privacy | The library stays on your Mac. Only text and images needed for embeddings and image descriptions go to Gemini. Nothing goes anywhere else. |
| Security | The Gemini API key is stored in the macOS Keychain. A search of the app's data folder for the key finds nothing. |
| Reliability | A failed fetch or AI call never loses a save. Failures are retried in the background and can be retried by hand. |
| Offline use | With no internet, you can still save, browse, plan, and get reminders. Search falls back to keywords, and processing waits until you're online. |
| Resource use | Under 300 MB of memory when idle in the menu bar. |
| Data safety | A force-quit during a save leaves the database readable, with the save either fully there or absent. |
| Portability | Every record has a permanent unique ID and timestamps, so it can move to the cloud later without a redesign. |
| Maintainability | Each platform's extractor and each AI provider sits behind its own small interface, so one can be swapped without touching the rest. |
| Platform | macOS 27 or later on Apple Silicon, since Apple's on-device AI requires both. **Decided** |

## 10. System design

### Architecture

```mermaid
graph TD
    User["You"] --> Shortcut["Global shortcut and save window"]
    User --> UI["Main window: home, library, search, planner"]
    Shortcut --> Main["Electron main process"]
    UI --> Main
    Main --> DB[("SQLite database")]
    Main --> Files["Screenshots and thumbnails folder"]
    Main --> Queue["Background processing queue"]
    Main --> Planner["Planner logic"]
    Queue --> Extractors["Platform extractors: preview data, YouTube details and transcript"]
    Queue --> OCR["Swift helper: Apple Vision text reading"]
    Queue --> AppleAI["Apple on-device model via fm serve: summaries, tags"]
    Queue --> Gemini["Gemini API: embeddings, image descriptions, plan arranging"]
    Planner --> Gemini
    Main --> Scheduler["Reminder scheduler"]
    Scheduler --> Notify["macOS notifications"]
    Extractors --> Web["Platform websites"]
```

### Components

- **Electron main process:** owns the database, files, global shortcut, menu bar icon, start at login, background queue, and scheduler. It also normalizes links and checks for duplicates (FR-5), exports the library (FR-26), and deletes saves with their files and plan items (FR-27). Electron with React and TypeScript, built with electron-vite. **Decided**
- **Windows:** a small save window and the main window, both in React. The main window is a sidebar app. The sidebar leads with a "Save a link" button, then Home, All saves, and one row per source (YouTube, Facebook, screenshots, and so on, each with a count). Today, the current plan, and Settings sit in the sidebar's footer. Home opens first: a paste-to-save box, the latest saves, a folder per source, and a one-line Today summary along the bottom. The library holds the grid, search, and the status and source filters (FR-16). Today and the week view (FR-19) are their own screens, one click away.
- **SQLite database:** one local file holding saves, plans, jobs, and settings. Keyword search uses SQLite's built-in full-text search, FTS5. better-sqlite3, and FTS5. **Decided**
- **Files folder:** screenshots and thumbnails under the app's data folder in `~/Library/Application Support/`.
- **Background queue:** a table of pending jobs, so work survives app restarts. Each save runs through these steps in order: extract, read text, describe image, summarize and tag, embed. Each step retries on failure. **Decided**
- **Platform extractors:** one small module per platform, all with the same interface. Every link first tries generic preview data. YouTube adds video details and the transcript.
- **Swift helper:** a small command-line program bundled with the app that runs Apple's Vision text reading on an image and prints the result as JSON. Electron can't call Apple's Swift frameworks directly. **Decided**
- **Apple on-device model:** reached through `fm serve`, a local server built into macOS 27 that speaks OpenAI's chat API. Used for summaries and tags with structured output. **Decided**
- **Gemini API:** used for search embeddings and image descriptions only. Called from the main process with your key, which lives in the macOS Keychain. **Decided**
- **Planner logic:** spreads items, rolls unfinished items forward (FR-21), and validates AI arrangements before applying them (FR-20).
- **Reminder scheduler:** checks each minute for reminders due and shows a notification. Missed reminders, for example while the Mac was asleep, show once on wake. **Decided**

### Processing a save

```mermaid
graph LR
    A["Save created"] --> B["Extract preview data and platform details"]
    B --> C{"Has image or screenshot?"}
    C -- yes --> D["Read text with Vision, describe with Gemini"]
    C -- no --> E["Summarize and tag with Apple model"]
    D --> E
    E --> F["Build search text and embed with Gemini"]
    F --> G["Save ready"]
```

### Search

1. Turn the query into an embedding with Gemini.
2. Compare it with every save's embedding using cosine similarity. For one person's library, a direct comparison takes milliseconds. If it ever gets slow, the sqlite-vec extension adds a proper vector index. **Decided**
3. Run the same query through full-text keyword search.
4. Merge the two result lists, with exact keyword hits boosted, and return the top results.

### Planner spreading

- **By count:** split N items across D days as evenly as possible, keeping the selection order.
- **By time:** with a daily budget, fill each day in order until adding the next video would exceed the budget. Items with unknown length count as 15 minutes. **Decided**
- **With AI:** send the unfinished items (title, note, length, under short keys instead of IDs) and your instruction to Gemini 2.5 Flash with a schema requiring a day for every item. If the answer misses items or uses invalid days, leave the plan as it was and say so.

## 11. Data model

```mermaid
erDiagram
    SAVE ||--o{ PLAN_ITEM : "appears in"
    PLAN ||--o{ PLAN_ITEM : contains
    SAVE ||--o{ JOB : "processed by"
    SAVE {
        text id "UUID"
        text kind "link or screenshot"
        text url "nullable"
        text platform
        text note
        text title
        text author
        text caption
        text transcript
        integer duration_seconds
        text extracted_text "from Vision"
        text image_description "from Gemini"
        text summary
        text tags "JSON array"
        blob embedding
        text thumbnail_path
        text screenshot_path
        text status "processing, ready, partial"
        integer done
        text created_at
        text updated_at
    }
    PLAN {
        text id "UUID"
        text name
        text start_date
        text end_date
        integer daily_minutes "nullable"
        text reminder_time
        text created_at
        text updated_at
    }
    PLAN_ITEM {
        text id "UUID"
        text plan_id
        text save_id
        text day "date"
        integer position
        integer done
        text done_at
    }
    JOB {
        text id "UUID"
        text save_id
        text step
        text status
        integer attempts
        text last_error
        text run_after
    }
```

Settings (shortcut, default reminder time, Gemini model names) live in a small key-value table.

## 12. Key decisions

**Electron on Mac first, Android later, no iOS.** Decided. You work on a Mac, Electron uses the web skills you already have, and Android is cheaper to publish than iOS. It costs memory, since Electron apps use more than native ones. Rejected: a native Swift app, which would mean learning Swift before building anything.

**Local storage now, cloud later.** Decided. One device needs no sync, and local is simpler and free. It costs automatic backup, and a migration when Android arrives, which export, permanent IDs, and timestamps soften. Convex is the likely cloud backend for its built-in vector search, server functions, and real-time sync. Rejected for now: cloud from the start, which adds accounts and hosting for one user.

**Split AI work between Apple and Gemini.** Decided, from probes run on your Mac. Rejected: Apple for everything (results below), and Gemini for everything, which costs money for jobs Apple does well for free.

| Probe | Result | Decision |
|---|---|---|
| Apple model summarizing and tagging text | Accurate tags in about 3 seconds | Apple on-device model |
| Apple model describing images | Vague, and invented text when reading screenshots | Gemini |
| Apple Vision reading text in images | Key text right, small text partly garbled | Apple Vision |
| Apple NLEmbedding for search | Right answer 4 of 5 times, with very thin margins | Gemini |
| Apple model arranging a plan (gate D) | Placed items by position, 0 of 5 with the items shuffled | Gemini 2.5 Flash, 5 of 5 |

**Links, not video files.** Decided. Storing video is expensive and uses disk space. Videos are understood through titles, captions, and transcripts instead. Rejected: screen-recording reels, for the effort per save.

**The app leads with saving; the planner is one click away.** Decided 2026-11-15, replacing an earlier decision. The main window opens on Home, which is built around a paste-to-save box, the newest saves, and a folder per source. The sidebar puts the Save button and the sources first and keeps Today and the current plan as quiet rows in its footer. Today's progress still shows on Home as a thin summary bar, so a running plan is never out of sight. Planning is what sets the app apart, and it still gets its own screens, but the first impression is a place where saves land. Rejected: the earlier layout, which opened on today's plan in a strip above the library and read as a planner app with a library attached; opening on the planner alone, which hides the library while a plan runs; and a library with no planning on the first screen, which buries the app's distinct feature.

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Facebook and Instagram links expose little or nothing | Those saves rely on your note and screenshots | Screenshot saving is in the first version. Test real links early. |
| YouTube transcripts have no official public API for other people's videos | Transcripts may break when YouTube changes things | Treat transcripts as a bonus. Title, description, and your note still work. |
| YouTube video length may need YouTube's Data API | Time-based planning gets less accurate | Use a free Data API key, or read it from the page, or let unknown lengths use the estimate. |
| Gemini may arrange plans poorly, or its free tier runs out | "Arrange with AI" gives odd results or says the limit is used up | Validate its answers, leave the plan unchanged when they don't fit, offer Undo, and allow dragging. |
| `fm serve` or the Swift helper behaves differently across macOS updates | AI steps fail after an update | Keep AI providers behind an interface. Gemini can take over any step. |
| Planner turns into homework and gets ignored | You stop using the app | Painless skipping, automatic roll-forward, fast plan setup. Judge after two weeks of real use. |
| Mac dies with the only copy of the library | Saves lost | Export, plus keeping the data folder in Time Machine backups. |

## 14. Open questions

1. **Which Gemini models to use.** **Open.** Check Google's current model list and free-tier limits, then run one embedding call and one image description call from a test script.
2. **How to fetch YouTube details.** **Open.** Try the official Data API with a free key and oEmbed plus page reading on 3 to 5 real links, and keep whichever returns length every time.
3. **Can Apple's model arrange plans well?** **Answered 2026-11-15: no.** With 7 shuffled recipes it passed 0 of 5, placing items by position. Gemini 2.5 Flash passed 5 of 5 on the same test, so Arrange with AI uses Gemini.

## 15. How we'll know it works

Use it for two weeks with real saves, then check:

- Did you stop sending posts to yourself on Messenger?
- Could you find saves by describing them, on the first or second try?
- Did you actually watch, cook, or try more of what you saved than before?
- Did the reminders help, or did you start ignoring them?

If the answers are mostly yes, consider Android and cloud sync next. If not, this document is where to look for which assumption was wrong.

## 16. Next steps

1. Build the UI from [design-system.md](design-system.md) and the design canvas it names.
2. Bring `planning/save-and-plan-roadmap.md` in line with this version through `to-roadmap`.
3. Settle the three open questions through the roadmap's decision gates.
