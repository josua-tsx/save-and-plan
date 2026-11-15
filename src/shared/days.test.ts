import { expect, test } from 'vitest'
import { addDays, daysBetween, localDay, weekdayShort } from './days'

test('days are local and survive a clock change', () => {
  expect(localDay(new Date(2026, 10, 15, 23, 30))).toBe('2026-11-15')
  expect(localDay(new Date(2026, 10, 15, 0, 5))).toBe('2026-11-15')
  expect(addDays('2026-03-07', 1)).toBe('2026-03-08')
  expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
  expect(addDays('2026-11-01', -1)).toBe('2026-10-31')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(daysBetween('2026-11-15', '2026-11-21')).toBe(6)
  expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
  expect(daysBetween('2026-11-21', '2026-11-15')).toBe(-6)
  expect(weekdayShort('2026-11-20')).toBe('Fri')
})
