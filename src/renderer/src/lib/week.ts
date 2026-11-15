import { addDays, daysBetween } from '@shared/days'
import { itemMinutes } from '@shared/spread'
import type { PlanDay, Save, TodayItem } from '@shared/types'

export function weekCount(days: PlanDay[]): number {
  return Math.max(1, Math.ceil(days.length / 7))
}

/** The week holding today, 0-based. */
export function initialWeek(startDay: string, today: string, count: number): number {
  const week = Math.floor(daysBetween(startDay, today) / 7)
  return Math.min(Math.max(week, 0), count - 1)
}

export function weekDays(days: PlanDay[], startDay: string, week: number): PlanDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(startDay, week * 7 + i)
    return days.find((entry) => entry.day === day) ?? { day, items: [] }
  })
}

/** Inserts at `index`, clamped, the way the main process does, adding the day if it's missing. */
function insert(days: PlanDay[], entry: TodayItem, toDay: string, index: number): PlanDay[] {
  const next = days.some((day) => day.day === toDay)
    ? days
    : [...days, { day: toDay, items: [] }].sort((a, b) => (a.day < b.day ? -1 : 1))
  return next.map((day) => {
    if (day.day !== toDay) return day
    const items = [...day.items]
    items.splice(Math.min(Math.max(index, 0), items.length), 0, entry)
    return { ...day, items }
  })
}

export function applyRemove(days: PlanDay[], itemId: string): PlanDay[] {
  return days.map((day) =>
    day.items.some((entry) => entry.id === itemId)
      ? { ...day, items: day.items.filter((entry) => entry.id !== itemId) }
      : day
  )
}

export function applyMove(
  days: PlanDay[],
  itemId: string,
  toDay: string,
  index: number
): PlanDay[] {
  const entry = days.flatMap((day) => day.items).find((candidate) => candidate.id === itemId)
  if (!entry) return days
  return insert(applyRemove(days, itemId), entry, toDay, index)
}

export function applyAdd(
  days: PlanDay[],
  entry: TodayItem,
  toDay: string,
  index: number
): PlanDay[] {
  return insert(days, entry, toDay, index)
}

/** Planned minutes over the budget, or done items over all items when there's no budget. */
export function dayFill(day: PlanDay, budget: number | null): number {
  if (budget === null) {
    return day.items.length ? day.items.filter((entry) => entry.done).length / day.items.length : 0
  }
  return Math.min(day.items.reduce((sum, entry) => sum + entry.minutes, 0) / budget, 1)
}

/** A shelf save as a card. Its id is prefixed so it never collides with a plan item's. */
export function shelfItem(save: Save): TodayItem {
  const { minutes, guessed } = itemMinutes(save.durationSeconds)
  return { id: `save:${save.id}`, save, done: false, minutes, guessed, rolledFrom: null }
}
