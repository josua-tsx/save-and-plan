import { addDays, daysBetween, weekdayShort } from '@shared/days'
import { itemMinutes, spreadByCount, spreadByTime } from '@shared/spread'
import type { PlanDay, Save, TodayPlan } from '@shared/types'
import { displayUrl } from './format'

export interface PreviewDay {
  day: string
  saves: Save[]
  minutes: number
  guessed: boolean
}

export function saveName(save: Save): string {
  return (
    save.title ?? save.caption ?? save.summary ?? (save.url ? displayUrl(save.url) : 'Screenshot')
  )
}

export function formatMinutes(minutes: number, guessed: boolean): string {
  return `${guessed ? 'about ' : ''}${minutes} min`
}

/** The same spread the main process stores, including days past the end date. */
export function previewDays(
  saves: Save[],
  startDay: string,
  endDay: string,
  dailyMinutes: number | null
): PreviewDay[] {
  const dayCount = daysBetween(startDay, endDay) + 1
  const lengths = saves.map((save) => itemMinutes(save.durationSeconds))
  const indexes =
    dailyMinutes === null
      ? spreadByCount(saves.length, dayCount)
      : spreadByTime(
          lengths.map((length) => length.minutes),
          dayCount,
          dailyMinutes
        )
  const total = Math.max(dayCount, ...indexes.map((i) => i + 1))
  const days: PreviewDay[] = Array.from({ length: total }, (_, i) => ({
    day: addDays(startDay, i),
    saves: [],
    minutes: 0,
    guessed: false
  }))
  saves.forEach((save, i) => {
    days[indexes[i]].saves.push(save)
    days[indexes[i]].minutes += lengths[i].minutes
    if (lengths[i].guessed) days[indexes[i]].guessed = true
  })
  return days
}

/** The budget bar's label and how full it is, from 0 to 1. */
export function progressLabel(today: TodayPlan): {
  headline: string
  detail: string
  fill: number
} {
  const done = today.items.filter((item) => item.done)
  const finished = done.length === today.items.length
  const budget = today.plan.dailyMinutes
  if (budget === null) {
    return {
      headline: `${done.length} of ${today.items.length} done`,
      detail: finished ? 'done for today' : `day ${today.dayNumber} of ${today.dayCount}`,
      fill: today.items.length ? done.length / today.items.length : 0
    }
  }
  const used = done.reduce((sum, item) => sum + item.minutes, 0)
  return {
    headline: `${used} of ${budget} min`,
    detail: finished ? 'done for today' : `${Math.max(budget - used, 0)} min left today`,
    fill: Math.min(used / budget, 1)
  }
}

export function leftLabel(left: number): string {
  return left === 0 ? 'done for today' : `${left} left`
}

export function rolledTag(day: string | null): string | null {
  return day ? `from ${weekdayShort(day)}` : null
}

export function overflowNote(days: number): string | null {
  if (days <= 0) return null
  return `Runs ${days} ${days === 1 ? 'day' : 'days'} past your end date`
}

/** "15 / 45" with a budget, "30 min" without, and "about" when any length is a guess. */
export function dayTotalLabel(day: PlanDay, budget: number | null): string {
  const minutes = day.items.reduce((sum, item) => sum + item.minutes, 0)
  const about = day.items.some((item) => item.guessed) ? 'about ' : ''
  return budget === null ? `${about}${minutes} min` : `${about}${minutes} / ${budget}`
}

export function weekLabel(week: number, count: number): string {
  return `Week ${week + 1} of ${count}`
}
