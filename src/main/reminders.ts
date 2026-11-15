import { saveName } from '@shared/names'
import type { Plan, TodayPlan, TodayView } from '@shared/types'

export interface ReminderRow {
  plan: Plan
  remindedDay: string | null
}

/** Plans whose time has come today, that have not reminded yet today, and that have items left. */
export function dueReminders(rows: ReminderRow[], today: TodayView, nowTime: string): TodayPlan[] {
  return rows.flatMap((row) => {
    if (row.remindedDay === today.day || row.plan.reminderTime > nowTime) return []
    const block = today.plans.find((b) => b.plan.id === row.plan.id)
    return block && block.items.some((item) => !item.done) ? [block] : []
  })
}

export function reminderText(block: TodayPlan): { title: string; subtitle: string; body: string } {
  const left = block.items.filter((item) => !item.done)
  const minutes = left.reduce((sum, item) => sum + item.minutes, 0)
  const about = left.some((item) => item.guessed) ? 'about ' : ''
  const saves = left.length === 1 ? 'save' : 'saves'
  return {
    title: `${left.length} ${saves} today, ${about}${minutes} min`,
    subtitle: block.plan.name,
    body: left.map((item) => saveName(item.save)).join(', ')
  }
}

const CHECK_EVERY_MS = 60_000

export interface ReminderScheduler {
  start(): void
  stop(): void
}

/** Checks at start, once a minute, and on wake, so a reminder missed during sleep still shows. */
export function createReminderScheduler(deps: {
  check(): void
  every(ms: number, fn: () => void): () => void
  onResume(fn: () => void): () => void
}): ReminderScheduler {
  let stops: (() => void)[] = []
  return {
    start() {
      deps.check()
      stops = [deps.every(CHECK_EVERY_MS, deps.check), deps.onResume(deps.check)]
    },
    stop() {
      for (const stop of stops) stop()
      stops = []
    }
  }
}
