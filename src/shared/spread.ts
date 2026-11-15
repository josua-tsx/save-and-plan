/** Saves with no known length count as this many minutes. */
export const UNKNOWN_MINUTES = 15

export function itemMinutes(durationSeconds: number | null): { minutes: number; guessed: boolean } {
  return durationSeconds && durationSeconds > 0
    ? { minutes: Math.max(1, Math.round(durationSeconds / 60)), guessed: false }
    : { minutes: UNKNOWN_MINUTES, guessed: true }
}

/** The day index for each item, in order, with day sizes at most one apart. */
export function spreadByCount(count: number, days: number): number[] {
  return Array.from({ length: count }, (_, i) => Math.floor((i * days) / count))
}

/**
 * Fills each day in order until the next item would pass the budget. An item longer than the
 * budget gets a day to itself. Indexes reach past `days` when the items don't fit.
 */
export function spreadByTime(minutes: number[], _days: number, budget: number): number[] {
  const result: number[] = []
  let day = 0
  let used = 0
  for (const length of minutes) {
    if (used > 0 && used + length > budget) {
      day += 1
      used = 0
    }
    result.push(day)
    used += length
  }
  return result
}
