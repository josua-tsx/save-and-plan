import { describe, expect, it, vi } from 'vitest'
import { dayLabel } from '@shared/days'
import type { PlanDays, Save, TodayItem } from '@shared/types'
import { menuTemplate } from './planMenu'

const item = (id: string, done = false): TodayItem => ({
  id,
  save: { id: `s-${id}` } as Save,
  done,
  minutes: 15,
  guessed: true,
  rolledFrom: null
})

const plan: PlanDays = {
  plan: {
    id: 'p',
    name: 'Week',
    startDay: '2026-11-14',
    endDay: '2026-11-17',
    dailyMinutes: null,
    reminderTime: '09:00',
    createdAt: ''
  },
  days: [
    { day: '2026-11-14', items: [item('old', true)] },
    { day: '2026-11-15', items: [item('a')] },
    { day: '2026-11-16', items: [] },
    { day: '2026-11-17', items: [item('b')] }
  ],
  finished: null
}

describe('menuTemplate', () => {
  it('move to lists today onward and greys the current day', () => {
    const move = vi.fn()
    const [moveTo] = menuTemplate(plan, 'a', '2026-11-15', { move, remove: vi.fn() })
    expect(moveTo.label).toBe('Move to')
    expect(moveTo.enabled).not.toBe(false)
    const days = moveTo.submenu as { label: string; enabled?: boolean; click(): void }[]
    expect(days.map((d) => d.label)).toEqual(['Sun, Nov 15', 'Mon, Nov 16', 'Tue, Nov 17'])
    expect(days.map((d) => d.enabled)).toEqual([false, true, true])
    days[2].click()
    expect(move).toHaveBeenCalledWith('2026-11-17')
  })

  it("a done item can't be moved", () => {
    const [moveTo] = menuTemplate(plan, 'old', '2026-11-15', { move: vi.fn(), remove: vi.fn() })
    expect(moveTo.enabled).toBe(false)
  })

  it('remove sits after a separator', () => {
    const remove = vi.fn()
    const template = menuTemplate(plan, 'b', '2026-11-15', { move: vi.fn(), remove })
    expect(template.map((entry) => entry.type ?? entry.label)).toEqual([
      'Move to',
      'separator',
      'Remove from plan'
    ])
    ;(template[2].click as () => void)()
    expect(remove).toHaveBeenCalled()
  })

  it('days read as weekday, month and date', () => {
    expect(dayLabel('2026-11-15')).toBe('Sun, Nov 15')
  })
})
