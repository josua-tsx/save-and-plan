import { describe, expect, it } from 'vitest'
import type { Plan, Save, TodayItem, TodayPlan, TodayView } from '@shared/types'
import { createReminderScheduler, dueReminders, reminderText } from './reminders'

const TODAY = '2026-11-15'

function save(title: string): Save {
  return {
    id: title,
    kind: 'link',
    url: `https://example.com/${title}`,
    platform: 'youtube',
    note: '',
    title,
    author: null,
    caption: null,
    durationSeconds: null,
    thumbnailPath: null,
    screenshotPath: null,
    extractedText: null,
    imageDescription: null,
    summary: null,
    tags: [],
    status: 'ready',
    done: false,
    planned: true,
    folderIds: [],
    createdAt: 'x',
    updatedAt: 'x'
  }
}

function plan(id: string, reminderTime = '09:00'): Plan {
  return {
    id,
    name: `Plan ${id}`,
    startDay: TODAY,
    endDay: '2026-11-21',
    dailyMinutes: null,
    reminderTime,
    createdAt: 'x'
  }
}

function item(title: string, minutes = 10, done = false, guessed = false): TodayItem {
  return { id: title, save: save(title), done, minutes, guessed, rolledFrom: null }
}

function block(p: Plan, items: TodayItem[]): TodayPlan {
  return { plan: p, dayNumber: 1, dayCount: 7, items }
}

function view(plans: TodayPlan[]): TodayView {
  return { day: TODAY, plans, tomorrow: [], running: [], finished: [] }
}

describe('due reminders', () => {
  const p = plan('a')
  const today = view([block(p, [item('one')])])
  const due = (remindedDay: string | null, now: string): string[] =>
    dueReminders([{ plan: p, remindedDay }], today, now).map((b) => b.plan.id)

  it('a reminder is due after its time on its day', () => {
    expect(due(null, '09:00')).toEqual(['a'])
    expect(due(null, '11:30')).toEqual(['a'])
    expect(due(null, '08:59')).toEqual([])
  })

  it('a reminder shows once a day', () => {
    expect(due(TODAY, '11:30')).toEqual([])
    expect(due('2026-11-14', '11:30')).toEqual(['a'])
  })

  it('nothing left means no reminder', () => {
    const allDone = view([block(p, [item('one', 10, true)])])
    expect(dueReminders([{ plan: p, remindedDay: null }], allDone, '10:00')).toEqual([])
    expect(dueReminders([{ plan: p, remindedDay: null }], view([]), '10:00')).toEqual([])
  })

  it('a missed reminder shows once after waking', () => {
    let tick = (): void => {}
    let resume = (): void => {}
    const rows = [{ plan: p, remindedDay: '2026-11-14' as string | null }]
    let now = '08:00'
    const shown: string[] = []
    const scheduler = createReminderScheduler({
      check: () => {
        for (const b of dueReminders(rows, today, now)) {
          shown.push(b.plan.id)
          rows[0].remindedDay = TODAY
        }
      },
      every: (ms, fn) => {
        expect(ms).toBe(60_000)
        tick = fn
        return () => {}
      },
      onResume: (fn) => {
        resume = fn
        return () => {}
      }
    })
    scheduler.start()
    expect(shown).toEqual([])
    now = '11:30'
    resume()
    expect(shown).toEqual(['a'])
    tick()
    expect(shown).toEqual(['a'])
    scheduler.stop()
  })

  it('stop removes the timer and the resume hook', () => {
    const stopped: string[] = []
    const scheduler = createReminderScheduler({
      check: () => {},
      every: () => () => stopped.push('every'),
      onResume: () => () => stopped.push('resume')
    })
    scheduler.start()
    scheduler.stop()
    expect(stopped.sort()).toEqual(['every', 'resume'])
  })
})

describe('reminder text', () => {
  it('the notification reads as the design copy says', () => {
    const p = plan('a')
    expect(
      reminderText(
        block(p, [
          item('Dune talk', 15),
          item('Knife skills', 18, false, true),
          item('Gone already', 30, true),
          item('Sourdough', 12)
        ])
      )
    ).toEqual({
      title: '3 saves today, about 45 min',
      subtitle: 'Plan a',
      body: 'Dune talk, Knife skills, Sourdough'
    })
    expect(reminderText(block(p, [item('Dune talk', 18)])).title).toBe('1 save today, 18 min')
  })
})
