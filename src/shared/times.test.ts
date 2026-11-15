import { expect, test } from 'vitest'
import { isTime, timeLabel } from './times'

test('times read as the clock does', () => {
  expect(isTime('09:00')).toBe(true)
  expect(isTime('23:59')).toBe(true)
  for (const bad of ['9:00', '24:00', '12:60', '', 9, null]) expect(isTime(bad)).toBe(false)
  expect(timeLabel('09:00')).toBe('9:00 AM')
  expect(timeLabel('12:30')).toBe('12:30 PM')
  expect(timeLabel('00:15')).toBe('12:15 AM')
  expect(timeLabel('18:05')).toBe('6:05 PM')
})
