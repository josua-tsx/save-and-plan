import { addDays, daysBetween } from '@shared/days'
import { itemMinutes, spreadByCount, spreadByTime } from '@shared/spread'
import type { Save } from '@shared/types'

export interface PreviewDay {
  day: string
  saves: Save[]
  minutes: number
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
  const lengths = saves.map((save) => itemMinutes(save.durationSeconds).minutes)
  const indexes =
    dailyMinutes === null
      ? spreadByCount(saves.length, dayCount)
      : spreadByTime(lengths, dayCount, dailyMinutes)
  const total = Math.max(dayCount, ...indexes.map((i) => i + 1))
  const days: PreviewDay[] = Array.from({ length: total }, (_, i) => ({
    day: addDays(startDay, i),
    saves: [],
    minutes: 0
  }))
  saves.forEach((save, i) => {
    days[indexes[i]].saves.push(save)
    days[indexes[i]].minutes += lengths[i]
  })
  return days
}

export function overflowNote(days: number): string | null {
  if (days <= 0) return null
  return `Runs ${days} ${days === 1 ? 'day' : 'days'} past your end date`
}
