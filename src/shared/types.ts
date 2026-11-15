export type Platform =
  'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'x' | 'reddit' | 'pinterest' | 'other'

export interface Save {
  id: string
  kind: 'link' | 'screenshot'
  url: string | null
  platform: Platform
  note: string
  title: string | null
  author: string | null
  caption: string | null
  durationSeconds: number | null
  thumbnailPath: string | null
  screenshotPath: string | null
  extractedText: string | null
  imageDescription: string | null
  summary: string | null
  tags: string[]
  status: 'processing' | 'ready' | 'partial'
  /** True when any of its plan items is checked. */
  done: boolean
  /** True when it is in any plan. */
  planned: boolean
  /** The owner's folders holding it. */
  folderIds: string[]
  createdAt: string
  updatedAt: string
}

export interface Folder {
  id: string
  name: string
  createdAt: string
}

/** System follows macOS. */
export type Appearance = 'system' | 'light' | 'dark'

/** Null from `importLibrary` means the folder picker was cancelled. */
export type ImportSummary =
  | { ok: true; added: number; skipped: number }
  | { ok: false; error: 'not_export' | 'newer' | 'failed' }

export type FolderNameResult =
  { ok: true; folder: Folder } | { ok: false; error: 'invalid' | 'taken' }

/** Days are local dates as YYYY-MM-DD. */
export interface Plan {
  id: string
  name: string
  startDay: string
  endDay: string
  dailyMinutes: number | null
  /** Local HH:MM, 24-hour. */
  reminderTime: string
  createdAt: string
}

export interface TodayItem {
  id: string
  save: Save
  done: boolean
  minutes: number
  guessed: boolean
  /** The day it was first planned for, when unchecked days moved it forward. */
  rolledFrom: string | null
}

export interface TodayPlan {
  plan: Plan
  dayNumber: number
  dayCount: number
  items: TodayItem[]
}

/** A plan whose items are all done. Unchecking one makes it a running plan again. */
export interface FinishedPlan {
  plan: Plan
  startDay: string
  /** The local day of the last check. */
  finishDay: string
  saves: number
  minutes: number
  guessed: boolean
}

export interface TodayView {
  day: string
  plans: TodayPlan[]
  tomorrow: TodayItem[]
  running: { plan: Plan; left: number }[]
  /** Every finished plan, oldest first. */
  finished: FinishedPlan[]
}

export interface PlanDay {
  day: string
  items: TodayItem[]
}

/** Every day from the start through the latest of the end day, the last item's day, and today. */
export interface PlanDays {
  plan: Plan
  days: PlanDay[]
  finished: FinishedPlan | null
}

export interface Placement {
  itemId: string
  day: string
}

export type ArrangeError =
  'no_key' | 'key_rejected' | 'busy' | 'offline' | 'invalid' | 'nothing' | 'too_many' | 'stopped'

export type ArrangeResult = { ok: true } | { ok: false; error: ArrangeError }

export interface CreatePlanInput {
  name: string
  startDay: string
  endDay: string
  dailyMinutes: number | null
  reminderTime: string
  saveIds: string[]
}

export type CreatePlanResult = { ok: true; plan: Plan } | { ok: false; error: 'invalid' | 'failed' }

export type CreateSaveResult =
  | { ok: true; save: Save; duplicate: boolean }
  | { ok: false; error: 'invalid_url' | 'invalid_image' | 'failed' }

export interface ShortcutState {
  accelerator: string
  registered: boolean
}

/** What the settings window may know about the Gemini key. The key itself never leaves main. */
export interface GeminiKeyState {
  set: boolean
  /** Gemini refused the saved key on the last request. */
  rejected: boolean
}

export type SetGeminiKeyResult =
  { ok: true; state: GeminiKeyState } | { ok: false; reason: 'invalid' | 'unavailable' }
