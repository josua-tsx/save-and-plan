import { describe, expect, it } from 'vitest'
import type { PlanDay, Save, TodayItem } from '@shared/types'
import { applyAdd, applyMove, applyRemove, dayFill, initialWeek, weekCount, weekDays } from './week'

const item = (id: string, minutes = 15, done = false): TodayItem => ({
  id,
  save: { id: `s-${id}` } as Save,
  done,
  minutes,
  guessed: false,
  rolledFrom: null
})

const days = (...lists: string[][]): PlanDay[] =>
  lists.map((ids, i) => ({ day: `2026-11-${15 + i}`, items: ids.map((id) => item(id)) }))

const ids = (list: PlanDay[]): string[][] => list.map((day) => day.items.map((entry) => entry.id))

const span = (n: number): PlanDay[] =>
  Array.from({ length: n }, (_, i) => ({
    day: `2026-11-${String(1 + i).padStart(2, '0')}`,
    items: []
  }))

describe('weeks', () => {
  it('week count covers the last day', () => {
    expect(weekCount(span(7))).toBe(1)
    expect(weekCount(span(8))).toBe(2)
    expect(weekCount([])).toBe(1)
  })

  it("the view opens on today's week", () => {
    expect(initialWeek('2026-11-01', '2026-11-15', 3)).toBe(2)
    expect(initialWeek('2026-11-01', '2026-10-20', 3)).toBe(0)
    expect(initialWeek('2026-11-01', '2026-12-30', 3)).toBe(2)
  })

  it('a week always has seven days', () => {
    const week = weekDays(span(9), '2026-11-01', 1)
    expect(week.map((day) => day.day)).toEqual([
      '2026-11-08',
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
      '2026-11-14'
    ])
    expect(week.every((day) => day.items.length === 0)).toBe(true)
  })
})

describe('applyMove', () => {
  it('applyMove matches the database', () => {
    expect(ids(applyMove(days(['a', 'b', 'c']), 'c', '2026-11-15', 0))).toEqual([['c', 'a', 'b']])
    expect(ids(applyMove(days(['a', 'b'], ['c', 'd']), 'a', '2026-11-16', 1))).toEqual([
      ['b'],
      ['c', 'a', 'd']
    ])
    const start = days(['a', 'b', 'c'])
    expect(ids(applyMove(start, 'b', '2026-11-15', 1))).toEqual(ids(start))
    expect(ids(applyMove(start, 'c', '2026-11-15', 99))).toEqual(ids(start))
    expect(applyMove(start, 'zzz', '2026-11-15', 0)).toBe(start)
  })

  it('applyMove adds a day it lacks', () => {
    const moved = applyMove(days(['a']), 'a', '2026-11-17', 0)
    expect(moved.map((day) => day.day)).toEqual(['2026-11-15', '2026-11-17'])
    expect(ids(moved)).toEqual([[], ['a']])
  })

  it('applyMove works on fresh data', () => {
    const fresh = days(['a'], ['b', 'new'])
    expect(ids(applyMove(fresh, 'a', '2026-11-16', 0))).toEqual([[], ['a', 'b', 'new']])
  })

  it('add and remove put shelf saves in and take cards out', () => {
    expect(ids(applyAdd(days(['a', 'b']), item('s'), '2026-11-15', 1))).toEqual([['a', 's', 'b']])
    expect(ids(applyRemove(days(['a', 'b']), 'a'))).toEqual([['b']])
  })
})

describe('dayFill', () => {
  it('day fill uses minutes with a budget and done items without', () => {
    const day: PlanDay = { day: '2026-11-15', items: [item('a', 30), item('b', 30, true)] }
    expect(dayFill(day, 120)).toBe(0.5)
    expect(dayFill(day, 45)).toBe(1)
    expect(dayFill(day, null)).toBe(0.5)
    expect(dayFill({ day: '2026-11-15', items: [] }, null)).toBe(0)
  })
})
