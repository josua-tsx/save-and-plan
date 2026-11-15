// Days are local calendar dates as YYYY-MM-DD. toISOString() is UTC and gives the wrong day
// for part of every day outside UTC.

const DAY_MS = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const pad = (n: number): string => String(n).padStart(2, '0')

export function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function parts(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number)
  return [y, m, d]
}

/** Noon keeps a daylight saving change from moving the date. */
function toDate(day: string): Date {
  const [y, m, d] = parts(day)
  return new Date(y, m - 1, d, 12)
}

export function addDays(day: string, n: number): string {
  const date = toDate(day)
  date.setDate(date.getDate() + n)
  return localDay(date)
}

export function daysBetween(from: string, to: string): number {
  const utc = (day: string): number => {
    const [y, m, d] = parts(day)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((utc(to) - utc(from)) / DAY_MS)
}

export function weekdayShort(day: string): string {
  return WEEKDAYS[toDate(day).getDay()]
}

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function weekdayLong(day: string): string {
  return WEEKDAYS_LONG[toDate(day).getDay()]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Sun, Nov 15" */
export function dayLabel(day: string): string {
  const [, m, d] = parts(day)
  return `${weekdayShort(day)}, ${MONTHS[m - 1]} ${d}`
}
