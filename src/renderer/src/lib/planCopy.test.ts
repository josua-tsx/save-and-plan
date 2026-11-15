import { describe, expect, it } from 'vitest'
import type { Plan, PlanDay, Save, TodayPlan } from '@shared/types'
import { spreadByCount, spreadByTime } from '@shared/spread'
import {
  dayTotalLabel,
  weekLabel,
  formatMinutes,
  leftLabel,
  finishedLine,
  overflowNote,
  previewDays,
  progressLabel,
  rolledTag
} from './planCopy'

function save(id: string, durationSeconds: number | null = null): Save {
  return {
    id,
    kind: 'link',
    url: `https://example.com/${id}`,
    platform: 'youtube',
    note: '',
    title: id,
    author: null,
    caption: null,
    durationSeconds,
    thumbnailPath: null,
    screenshotPath: null,
    extractedText: null,
    imageDescription: null,
    summary: null,
    tags: [],
    status: 'ready',
    done: false,
    planned: false,
    folderIds: [],
    createdAt: '2026-11-15T00:00:00.000Z',
    updatedAt: '2026-11-15T00:00:00.000Z'
  }
}

function todayPlan(dailyMinutes: number | null, items: [number, boolean][]): TodayPlan {
  return {
    plan: {
      id: 'p',
      name: 'Week',
      startDay: '2026-11-13',
      endDay: '2026-11-19',
      dailyMinutes,
      reminderTime: '09:00',
      createdAt: 'x'
    },
    dayNumber: 3,
    dayCount: 7,
    items: items.map(([minutes, done], i) => ({
      id: String(i),
      save: save(String(i)),
      done,
      minutes,
      guessed: false,
      rolledFrom: null
    }))
  }
}

describe('today copy', () => {
  it('progress reads as minutes with a budget', () => {
    expect(
      progressLabel(
        todayPlan(45, [
          [20, true],
          [10, true],
          [10, false]
        ])
      )
    ).toEqual({ headline: '30 of 45 min', detail: '15 min left today', fill: 30 / 45 })
  })

  it('progress reads as a count without one', () => {
    expect(
      progressLabel(
        todayPlan(null, [
          [15, true],
          [15, true],
          [15, false]
        ])
      )
    ).toEqual({ headline: '2 of 3 done', detail: 'day 3 of 7', fill: 2 / 3 })
  })

  it('a finished day says done for today', () => {
    expect(progressLabel(todayPlan(45, [[20, true]])).detail).toBe('done for today')
    expect(progressLabel(todayPlan(null, [[20, true]])).detail).toBe('done for today')
    expect(progressLabel(todayPlan(30, [[50, true]])).fill).toBe(1)
    expect(leftLabel(1)).toBe('1 left')
    expect(leftLabel(0)).toBe('done for today')
  })

  it('rolled items name their first weekday', () => {
    expect(rolledTag('2026-11-13')).toBe('from Fri')
    expect(rolledTag(null)).toBeNull()
  })
})

describe('sheet copy', () => {
  it('minutes read as the design copy says', () => {
    expect(formatMinutes(18, false)).toBe('18 min')
    expect(formatMinutes(15, true)).toBe('about 15 min')
  })

  it('preview matches the main process spread', () => {
    const saves = ['a', 'b', 'c', 'd'].map((id) => save(id))
    const byCount = previewDays(saves, '2026-11-15', '2026-11-21', null)
    expect(byCount).toHaveLength(7)
    const indexes = spreadByCount(4, 7)
    saves.forEach((s, i) => {
      expect(byCount[indexes[i]].saves).toContain(s)
    })
    expect(byCount[0]).toMatchObject({ day: '2026-11-15', minutes: 15, guessed: true })
    expect(byCount[2]).toMatchObject({ minutes: 0, guessed: false })

    const timed = [save('x', 2400), save('y', 2400), save('z', 2400)]
    const byTime = previewDays(timed, '2026-11-15', '2026-11-16', 45)
    expect(byTime.map((d) => d.day)).toEqual(['2026-11-15', '2026-11-16', '2026-11-17'])
    expect(spreadByTime([40, 40, 40], 2, 45)).toEqual([0, 1, 2])
    expect(byTime.map((d) => d.saves.map((s) => s.id))).toEqual([['x'], ['y'], ['z']])
    expect(byTime[0].minutes).toBe(40)
  })

  it('overflow is named', () => {
    expect(overflowNote(0)).toBeNull()
    expect(overflowNote(1)).toBe('Runs 1 day past your end date')
    expect(overflowNote(2)).toBe('Runs 2 days past your end date')
  })
})

describe('week copy', () => {
  const entry = (minutes: number, guessed: boolean): { minutes: number; guessed: boolean } => ({
    minutes,
    guessed
  })
  const day = (...lengths: { minutes: number; guessed: boolean }[]): PlanDay =>
    ({ day: '2026-11-15', items: lengths }) as unknown as PlanDay

  it('day totals read as the design copy says', () => {
    expect(dayTotalLabel(day(entry(15, false)), 45)).toBe('15 / 45')
    expect(dayTotalLabel(day(entry(10, false), entry(15, true)), 45)).toBe('about 25 / 45')
    expect(dayTotalLabel(day(entry(30, false)), null)).toBe('30 min')
    expect(dayTotalLabel(day(entry(15, true)), null)).toBe('about 15 min')
    expect(weekLabel(0, 2)).toBe('Week 1 of 2')
  })
})

describe('finishedLine', () => {
  const base = {
    plan: {} as Plan,
    startDay: '2026-11-10',
    finishDay: '2026-11-15',
    saves: 12,
    minutes: 180,
    guessed: false
  }
  it('counts saves, time, and days, with the start day included', () => {
    expect(finishedLine(base)).toBe('12 saves, 3 h, over 6 days')
  })
  it('uses singular forms, minutes under an hour, and about for a guess', () => {
    expect(
      finishedLine({ ...base, saves: 1, minutes: 45, finishDay: '2026-11-10', guessed: true })
    ).toBe('1 save, about 45 min, over 1 day')
    expect(finishedLine({ ...base, minutes: 210 })).toContain('3.5 h')
  })
})
