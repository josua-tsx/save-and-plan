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
    const input = { name: 'Long', startDay: '2026-11-15', endDay: '2026-11-21', saveIds: ids }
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
