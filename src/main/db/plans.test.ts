import type Database from 'better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import type { CreatePlanInput } from '@shared/types'
import { openDatabase } from './database'
import { createPlansRepo, type PlansRepo } from './plans'
import { createSavesRepo, type SavesRepo } from './saves'

let db: Database.Database
let saves: SavesRepo
let plans: PlansRepo
let clock: Date

beforeEach(() => {
  db = openDatabase(':memory:')
  saves = createSavesRepo(db)
  clock = new Date(2026, 10, 15, 9)
  plans = createPlansRepo(db, saves, () => clock)
})

function addSaves(count: number, minutes: (number | null)[] = []): string[] {
  return Array.from({ length: count }, (_, i) => {
    const r = saves.createLink({ url: `https://example.com/${i}-${Math.random()}`, note: '' })
    if (!r.ok) throw new Error('save failed')
    const length = minutes[i]
    if (length) saves.applyExtraction(r.save.id, { durationSeconds: length * 60 })
    return r.save.id
  })
}

function plan(saveIds: string[], overrides: Partial<CreatePlanInput> = {}): string {
  const r = plans.create({
    name: 'Week',
    startDay: '2026-11-15',
    endDay: '2026-11-21',
    dailyMinutes: null,
    reminderTime: '09:00',
    saveIds,
    ...overrides
  })
  if (!r.ok) throw new Error(`plan failed: ${r.error}`)
  return r.plan.id
}

type ItemRow = { save_id: string; day: string; position: number; rolled_from: string | null }
const items = (planId: string): ItemRow[] =>
  db
    .prepare<[string], ItemRow>(
      'SELECT save_id, day, position, rolled_from FROM plan_items WHERE plan_id = ? ORDER BY day, position'
    )
    .all(planId)

describe('create', () => {
  it('create spreads saves and keeps their order', () => {
    const ids = addSaves(7)
    const rows = items(plan(ids))
    expect(rows.map((r) => r.save_id)).toEqual(ids)
    expect(rows.map((r) => r.day)).toEqual([
      '2026-11-15',
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
      '2026-11-21'
    ])
    expect(rows.every((r) => r.position === 0)).toBe(true)
  })

  it('create uses minutes when a budget is set', () => {
    const ids = addSaves(3, [20, 20, 30])
    const rows = items(plan(ids, { dailyMinutes: 45 }))
    expect(rows.map((r) => [r.day, r.position])).toEqual([
      ['2026-11-15', 0],
      ['2026-11-15', 1],
      ['2026-11-16', 0]
    ])

    const long = addSaves(3, [40, 40, 40])
    const r = plans.create({
      name: 'Long',
      startDay: '2026-11-15',
      endDay: '2026-11-16',
      dailyMinutes: 45,
      reminderTime: '09:00',
      saveIds: long
    })
    expect(r.ok && r.plan.endDay).toBe('2026-11-17')
  })

  it('create ignores repeats and rejects unknown saves', () => {
    const [a, b] = addSaves(2)
    expect(items(plan([a, a, b]))).toHaveLength(2)
    expect(
      plans.create({
        name: 'Bad',
        startDay: '2026-11-15',
        endDay: '2026-11-21',
        dailyMinutes: null,
        reminderTime: '09:00',
        saveIds: [a, 'zzz']
      })
    ).toEqual({ ok: false, error: 'invalid' })
    expect(db.prepare('SELECT count(*) AS n FROM plans').get()).toEqual({ n: 1 })
  })

  it('create rejects bad input', () => {
    const ids = addSaves(1)
    const base: CreatePlanInput = {
      name: 'Week',
      startDay: '2026-11-15',
      endDay: '2026-11-21',
      dailyMinutes: null,
      reminderTime: '09:00',
      saveIds: ids
    }
    for (const change of [
      { name: '  ' },
      { name: 'x'.repeat(101) },
      { endDay: '2026-11-14' },
      { endDay: '2027-01-14' },
      { startDay: 'tomorrow' },
      { startDay: '2026-11-14' },
      { dailyMinutes: 4 },
      { dailyMinutes: 601 },
      { saveIds: [] }
    ]) {
      expect(plans.create({ ...base, ...change })).toEqual({ ok: false, error: 'invalid' })
    }
  })

  it('create rejects a budget spread past 60 days', () => {
    const ids = addSaves(61, Array(61).fill(30))
    const input = {
      name: 'Long',
      startDay: '2026-11-15',
      endDay: '2026-11-21',
      reminderTime: '09:00',
      saveIds: ids
    }
    expect(plans.create({ ...input, dailyMinutes: 30 })).toEqual({ ok: false, error: 'invalid' })
    expect(plans.create({ ...input, saveIds: ids.slice(1), dailyMinutes: 30 }).ok).toBe(true)
  })

  it('a save can be in two plans', () => {
    const [a] = addSaves(1)
    plan([a])
    plan([a], { name: 'Again' })
    expect(db.prepare('SELECT count(*) AS n FROM plan_items WHERE save_id = ?').get(a)).toEqual({
      n: 2
    })
    expect(saves.get(a)?.planned).toBe(true)
  })
})

describe('roll-forward and done', () => {
  it('roll-forward moves past items to today once', () => {
    const [x, y, z, done] = addSaves(4)
    clock = new Date(2026, 10, 12, 9)
    const id = plan([x, y, z, done], { startDay: '2026-11-12', endDay: '2026-11-15' })
    const setDay = db.prepare('UPDATE plan_items SET day = ?, position = ? WHERE save_id = ?')
    setDay.run('2026-11-12', 0, x)
    setDay.run('2026-11-13', 0, y)
    setDay.run('2026-11-15', 0, z)
    setDay.run('2026-11-12', 1, done)
    const doneItem = db.prepare('SELECT id FROM plan_items WHERE save_id = ?').get(done) as {
      id: string
    }
    plans.setDone(doneItem.id, true)

    const view = plans.today('2026-11-15')
    expect(view.plans[0].items.map((i) => [i.save.id, i.rolledFrom])).toEqual([
      [z, null],
      [x, '2026-11-12'],
      [y, '2026-11-13']
    ])
    const before = items(id)
    plans.today('2026-11-15')
    expect(items(id)).toEqual(before)
    expect(before.find((r) => r.save_id === done)?.day).toBe('2026-11-12')

    plans.today('2026-11-16')
    expect(items(id).find((r) => r.save_id === x)?.rolled_from).toBe('2026-11-12')
  })

  it('checking an item marks the save done', () => {
    const [a] = addSaves(1)
    plan([a])
    const item = plans.today('2026-11-15').plans[0].items[0]
    plans.setDone(item.id, true)
    expect(saves.get(a)?.done).toBe(true)
    expect(plans.today('2026-11-15').plans[0].items[0].done).toBe(true)
    plans.setDone(item.id, false)
    expect(saves.get(a)?.done).toBe(false)
  })

  it('deleting a save removes it from every plan', () => {
    const [a, b] = addSaves(2)
    plan([a, b], { endDay: '2026-11-15' })
    db.prepare('DELETE FROM saves WHERE id = ?').run(a)
    expect(plans.today('2026-11-15').plans[0].items.map((i) => i.save.id)).toEqual([b])
  })

  it('deleting a plan keeps its saves', () => {
    const [a, b] = addSaves(2)
    const first = plan([a, b])
    const second = plan([a], { name: 'Second' })
    expect(plans.delete(first)).toBe(true)
    expect(plans.get(first, '2026-11-15')).toBeNull()
    expect(items(first)).toEqual([])
    expect(saves.get(a)).not.toBeNull()
    expect(saves.get(b)).not.toBeNull()
    expect(items(second).map((r) => r.save_id)).toEqual([a])
    expect(plans.delete(first)).toBe(false)
  })

  it('lists the plans a save is in', () => {
    const [a, b] = addSaves(2)
    const first = plan([a, b])
    const second = plan([a], { name: 'Second' })
    expect(plans.ofSave(a)).toEqual([
      { id: first, name: 'Week' },
      { id: second, name: 'Second' }
    ])
    expect(plans.ofSave(b)).toEqual([{ id: first, name: 'Week' }])
    expect(plans.ofSave('nope')).toEqual([])
  })

  it('today groups by plan and lists tomorrow', () => {
    const [a, b, c] = addSaves(3)
    plan([a, b], { endDay: '2026-11-16' })
    plan([c], { name: 'Second', endDay: '2026-11-15' })
    const view = plans.today('2026-11-15')
    expect(view.day).toBe('2026-11-15')
    expect(view.plans.map((p) => p.plan.name)).toEqual(['Week', 'Second'])
    expect(view.plans[0]).toMatchObject({ dayNumber: 1, dayCount: 2 })
    expect(view.tomorrow.map((i) => i.save.id)).toEqual([b])
    expect(view.running.map((r) => [r.plan.name, r.left])).toEqual([
      ['Week', 2],
      ['Second', 1]
    ])
    expect(view.plans[0].items[0]).toMatchObject({ minutes: 15, guessed: true, done: false })
  })

  it('a plan past its end never reads beyond its day count', () => {
    const [a] = addSaves(1)
    clock = new Date(2026, 10, 10, 9)
    plan([a], { startDay: '2026-11-10', endDay: '2026-11-12' })
    const view = plans.today('2026-11-15')
    expect(view.plans[0]).toMatchObject({ dayNumber: 6, dayCount: 6 })
  })
})

describe('week editing', () => {
  const TODAY = '2026-11-15'
  const order = (planId: string, day: string): string[] =>
    items(planId)
      .filter((r) => r.day === day)
      .map((r) => r.save_id)
  const itemOf = (saveId: string): string =>
    (db.prepare('SELECT id FROM plan_items WHERE save_id = ?').get(saveId) as { id: string }).id
  const positions = (planId: string, day: string): number[] =>
    items(planId)
      .filter((r) => r.day === day)
      .map((r) => r.position)

  it('get lists every day of the plan', () => {
    const ids = addSaves(3)
    const id = plan(ids)
    const week = plans.get(id, TODAY)!
    expect(week.plan.id).toBe(id)
    expect(week.days.map((d) => d.day)).toEqual([
      '2026-11-15',
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
      '2026-11-21'
    ])
    expect(week.days.map((d) => d.items.map((i) => i.save.id))).toEqual([
      [ids[0]],
      [],
      [ids[1]],
      [],
      [ids[2]],
      [],
      []
    ])
    expect(plans.get('nope', TODAY)).toBeNull()
  })

  it('get reaches today and the last item', () => {
    const [a] = addSaves(1)
    clock = new Date(2026, 10, 10, 9)
    const id = plan([a], { startDay: '2026-11-10', endDay: '2026-11-12' })
    clock = new Date(2026, 10, 15, 9)
    const week = plans.get(id, TODAY)!
    expect(week.days.at(-1)?.day).toBe(TODAY)
    expect(week.days.at(-1)?.items.map((i) => i.save.id)).toEqual([a])
    expect(week.days).toHaveLength(6)
  })

  it('move reorders within a day', () => {
    const [a, b, c] = addSaves(3)
    const id = plan([a, b, c], { endDay: TODAY })
    expect(plans.move(itemOf(c), TODAY, 0, TODAY)).toBe(true)
    expect(order(id, TODAY)).toEqual([c, a, b])
    expect(positions(id, TODAY)).toEqual([0, 1, 2])
  })

  it('move between days renumbers both', () => {
    const [a, b, c, d] = addSaves(4)
    const id = plan([a, b, c, d], { endDay: '2026-11-16' })
    expect(order(id, TODAY)).toEqual([a, b])
    expect(plans.move(itemOf(a), '2026-11-16', 1, TODAY)).toBe(true)
    expect(order(id, TODAY)).toEqual([b])
    expect(positions(id, TODAY)).toEqual([0])
    expect(order(id, '2026-11-16')).toEqual([c, a, d])
    expect(positions(id, '2026-11-16')).toEqual([0, 1, 2])
  })

  it('move to its own spot changes nothing', () => {
    const [a, b, c] = addSaves(3)
    const id = plan([a, b, c], { endDay: TODAY })
    const before = items(id)
    expect(plans.move(itemOf(b), TODAY, 1, TODAY)).toBe(true)
    expect(items(id)).toEqual(before)
    expect(plans.move(itemOf(c), TODAY, 99, TODAY)).toBe(true)
    expect(items(id)).toEqual(before)
  })

  it('move and add refuse past days', () => {
    const [a, shelf] = addSaves(2)
    clock = new Date(2026, 10, 14, 9)
    const id = plan([a], { startDay: '2026-11-14', endDay: '2026-11-20' })
    clock = new Date(2026, 10, 15, 9)
    plans.get(id, TODAY)
    const before = items(id)
    for (const day of ['2026-11-14', '2026-11-13', '2026-01-13', '2026-02-30', 'soon']) {
      expect(plans.move(itemOf(a), day, 0, TODAY)).toBe(false)
      expect(plans.add(id, shelf, day, 0, TODAY)).toBe(false)
    }
    expect(plans.move(itemOf(a), '2027-01-13', 0, TODAY)).toBe(false)
    expect(plans.move(itemOf(a), '2027-01-12', 0, TODAY)).toBe(true)
    plans.move(itemOf(a), TODAY, 0, TODAY)
    expect(items(id)).toEqual(before)
    expect(plans.move('nope', TODAY, 0, TODAY)).toBe(false)
  })

  it('a plan rolled past 60 days still moves within today', () => {
    const [a, b] = addSaves(2)
    clock = new Date(2026, 8, 1, 9)
    const id = plan([a, b], { startDay: '2026-09-01', endDay: '2026-09-01' })
    clock = new Date(2026, 10, 15, 9)
    plans.get(id, TODAY)
    expect(plans.move(itemOf(b), TODAY, 0, TODAY)).toBe(true)
    expect(order(id, TODAY)).toEqual([b, a])
    expect(plans.move(itemOf(a), '2026-11-16', 0, TODAY)).toBe(false)
  })

  it('move past the end moves the end day', () => {
    const [a] = addSaves(1)
    const id = plan([a])
    expect(plans.move(itemOf(a), '2026-11-23', 0, TODAY)).toBe(true)
    expect(plans.get(id, TODAY)!.plan.endDay).toBe('2026-11-23')
  })

  it('move refuses done items', () => {
    const [a] = addSaves(1)
    const id = plan([a])
    plans.setDone(itemOf(a), true)
    const before = items(id)
    expect(plans.move(itemOf(a), '2026-11-16', 0, TODAY)).toBe(false)
    expect(items(id)).toEqual(before)
  })

  it('add puts a shelf save at the spot', () => {
    const [a, b, s] = addSaves(3)
    const id = plan([a, b], { endDay: TODAY })
    expect(saves.get(s)?.planned).toBe(false)
    expect(plans.add(id, s, TODAY, 1, TODAY)).toBe(true)
    expect(order(id, TODAY)).toEqual([a, s, b])
    expect(positions(id, TODAY)).toEqual([0, 1, 2])
    expect(saves.get(s)?.planned).toBe(true)
  })

  it('add refuses a save already in the plan or unknown', () => {
    const [a] = addSaves(1)
    const id = plan([a])
    expect(plans.add(id, a, '2026-11-16', 0, TODAY)).toBe(false)
    expect(plans.add(id, 'zzz', TODAY, 0, TODAY)).toBe(false)
    expect(plans.add('nope', a, TODAY, 0, TODAY)).toBe(false)
    expect(items(id)).toHaveLength(1)
  })

  it('planOf names the item plan', () => {
    const [a] = addSaves(1)
    const id = plan([a])
    expect(plans.planOf(itemOf(a))).toBe(id)
    expect(plans.planOf('nope')).toBeNull()
  })

  it('remove takes the item out', () => {
    const [a, b, c] = addSaves(3)
    const id = plan([a, b, c], { endDay: TODAY })
    plan([c], { name: 'Other' })
    expect(plans.remove(itemOf(a))).toBe(true)
    expect(order(id, TODAY)).toEqual([b, c])
    expect(positions(id, TODAY)).toEqual([0, 1])
    expect(saves.get(a)?.planned).toBe(false)
    const cItem = (
      db.prepare('SELECT id FROM plan_items WHERE save_id = ? AND plan_id = ?').get(c, id) as {
        id: string
      }
    ).id
    plans.remove(cItem)
    expect(saves.get(c)?.planned).toBe(true)
    expect(plans.remove('nope')).toBe(false)
  })
})

describe('reminders', () => {
  const TODAY = '2026-11-15'
  const row = (id: string): { plan: { reminderTime: string }; remindedDay: string | null } =>
    plans.reminderRows().find((r) => r.plan.id === id)!

  it('create stores the reminder time', () => {
    const [a, b] = addSaves(2)
    const id = plan([a], { reminderTime: '07:30' })
    expect(row(id).plan.reminderTime).toBe('07:30')
    expect(row(id).remindedDay).toBeNull()
    expect(
      plans.create({
        name: 'Bad',
        startDay: TODAY,
        endDay: TODAY,
        dailyMinutes: null,
        reminderTime: '7:30',
        saveIds: [b]
      })
    ).toEqual({ ok: false, error: 'invalid' })
  })

  it('setReminder refuses bad times', () => {
    const [a] = addSaves(1)
    const id = plan([a])
    for (const bad of ['25:00', '9:00', '']) {
      expect(plans.setReminder(id, bad, '10:00')).toBe(false)
    }
    expect(plans.setReminder('nope', '10:00', '10:00')).toBe(false)
    expect(row(id).plan.reminderTime).toBe('09:00')
    expect(plans.setReminder(id, '20:15', '10:00')).toBe(true)
    expect(row(id).plan.reminderTime).toBe('20:15')
  })

  it("a later time clears today's reminder", () => {
    const [a] = addSaves(1)
    const id = plan([a])
    plans.markReminded(id, TODAY)
    expect(row(id).remindedDay).toBe(TODAY)
    plans.setReminder(id, '08:00', '10:00')
    expect(row(id).remindedDay).toBe(TODAY)
    plans.setReminder(id, '18:00', '10:00')
    expect(row(id).remindedDay).toBeNull()
  })
})

describe('arrange', () => {
  const TODAY = '2026-11-15'
  const itemOf = (saveId: string): string =>
    (db.prepare('SELECT id FROM plan_items WHERE save_id = ?').get(saveId) as { id: string }).id
  const byDay = (planId: string): Record<string, string[]> => {
    const out: Record<string, string[]> = {}
    for (const r of items(planId)) (out[r.day] ??= []).push(r.save_id)
    return out
  }

  it('arrange moves items to the given days in order', () => {
    const ids = addSaves(3)
    const id = plan(ids)
    const ok = plans.arrange(
      id,
      [
        { itemId: itemOf(ids[2]), day: '2026-11-16' },
        { itemId: itemOf(ids[0]), day: '2026-11-16' },
        { itemId: itemOf(ids[1]), day: '2026-11-18' }
      ],
      TODAY
    )
    expect(ok).toBe(true)
    expect(byDay(id)).toEqual({ '2026-11-16': [ids[2], ids[0]], '2026-11-18': [ids[1]] })
    expect(items(id).map((r) => r.position)).toEqual([0, 1, 0])
  })

  it('arrange keeps done items first on their day', () => {
    const ids = addSaves(3)
    const id = plan(ids, { endDay: '2026-11-15' })
    plans.setDone(itemOf(ids[1]), true)
    const ok = plans.arrange(
      id,
      [
        { itemId: itemOf(ids[2]), day: TODAY },
        { itemId: itemOf(ids[0]), day: TODAY }
      ],
      TODAY
    )
    expect(ok).toBe(true)
    expect(byDay(id)[TODAY]).toEqual([ids[1], ids[2], ids[0]])
  })

  it('refuses when an item was finished meanwhile', () => {
    const ids = addSaves(2)
    const id = plan(ids)
    const before = items(id)
    plans.setDone(itemOf(ids[0]), true)
    const ok = plans.arrange(
      id,
      [
        { itemId: itemOf(ids[0]), day: '2026-11-20' },
        { itemId: itemOf(ids[1]), day: '2026-11-20' }
      ],
      TODAY
    )
    expect(ok).toBe(false)
    expect(items(id)).toEqual(before)
  })

  it('refuses a past day, a day after the end, an item from another plan, and a repeated item', () => {
    const ids = addSaves(2)
    const id = plan(ids)
    const other = addSaves(1)
    plan(other)
    const before = items(id)
    const a = itemOf(ids[0])
    expect(plans.arrange(id, [{ itemId: a, day: '2026-11-14' }], TODAY)).toBe(false)
    expect(plans.arrange(id, [{ itemId: a, day: '2026-11-22' }], TODAY)).toBe(false)
    expect(plans.arrange(id, [{ itemId: itemOf(other[0]), day: TODAY }], TODAY)).toBe(false)
    expect(
      plans.arrange(
        id,
        [
          { itemId: a, day: TODAY },
          { itemId: a, day: '2026-11-16' }
        ],
        TODAY
      )
    ).toBe(false)
    expect(plans.arrange(id, [{ itemId: 'nope', day: TODAY }], TODAY)).toBe(false)
    expect(items(id)).toEqual(before)
  })

  it('placements round-trips through arrange', () => {
    const ids = addSaves(5)
    const id = plan(ids)
    plans.setDone(itemOf(ids[3]), true)
    const original = plans.get(id, TODAY)
    const snapshot = plans.placements(id)
    expect(snapshot.map((p) => p.itemId)).toEqual([0, 1, 2, 4].map((i) => itemOf(ids[i])))
    plans.arrange(
      id,
      snapshot.map((p) => ({ ...p, day: '2026-11-21' })),
      TODAY
    )
    expect(plans.arrange(id, snapshot, TODAY)).toBe(true)
    expect(plans.get(id, TODAY)).toEqual(original)
  })
})

describe('finished plans', () => {
  const finish = (id: string, ids: string[], at: Date): void => {
    clock = at
    for (const save of ids) plans.setDone(itemOf(save, id), true)
  }
  const itemOf = (saveId: string, planId?: string): string =>
    (
      db
        .prepare(`SELECT id FROM plan_items WHERE save_id = ? ${planId ? 'AND plan_id = ?' : ''}`)
        .get(...(planId ? [saveId, planId] : [saveId])) as { id: string }
    ).id

  it('a plan is finished only when every item is done, and unchecking reopens it', () => {
    const [a, b] = addSaves(2)
    const id = plan([a, b])
    plans.setDone(itemOf(a, id), true)
    expect(plans.today('2026-11-15').finished).toEqual([])
    plans.setDone(itemOf(b, id), true)
    expect(plans.today('2026-11-15').finished.map((f) => f.plan.id)).toEqual([id])
    expect(plans.get(id, '2026-11-15')?.finished?.plan.id).toBe(id)
    plans.setDone(itemOf(b, id), false)
    expect(plans.today('2026-11-15').finished).toEqual([])
    expect(plans.get(id, '2026-11-15')?.finished).toBeNull()
  })

  it('the finish day is the day of the last check', () => {
    const [a, b] = addSaves(2)
    const id = plan([a, b])
    clock = new Date(2026, 10, 15, 9)
    plans.setDone(itemOf(a, id), true)
    finish(id, [b], new Date(2026, 10, 17, 23, 30))
    expect(plans.today('2026-11-18').finished[0]).toMatchObject({
      finishDay: '2026-11-17',
      startDay: '2026-11-15',
      saves: 2
    })
  })

  it('totals the minutes and marks a guess', () => {
    const [a, b] = addSaves(2, [20, null])
    const id = plan([a, b])
    finish(id, [a, b], new Date(2026, 10, 15, 12))
    expect(plans.today('2026-11-15').finished[0]).toMatchObject({ minutes: 35, guessed: true })
  })

  it('its saves stop counting as planned, a running plan keeps them', () => {
    const [a, b] = addSaves(2)
    const first = plan([a])
    plan([b], { name: 'Other' })
    plan([b], { name: 'Third' })
    finish(first, [a], new Date(2026, 10, 15, 12))
    expect(saves.get(a)?.planned).toBe(false)
    expect(saves.get(a)?.done).toBe(true)
    expect(saves.get(b)?.planned).toBe(true)
  })
})
