import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import { addDays, daysBetween, localDay } from '@shared/days'
import { itemMinutes, spreadByCount, spreadByTime } from '@shared/spread'
import { isTime } from '@shared/times'
import type {
  CreatePlanInput,
  CreatePlanResult,
  Placement,
  Plan,
  PlanDay,
  PlanDays,
  FinishedPlan,
  TodayItem,
  TodayPlan,
  TodayView
} from '@shared/types'
import type { SavesRepo } from './saves'

const MAX_NAME = 100
const MAX_DAYS = 60
const MIN_MINUTES = 5
const MAX_MINUTES = 600
const DAY = /^\d{4}-\d{2}-\d{2}$/

export interface PlansRepo {
  create(input: CreatePlanInput): CreatePlanResult
  setDone(itemId: string, done: boolean): void
  /** Moves every unchecked item on a day before `today` to the end of `today`. */
  rollForward(today: string): void
  /** Rolls forward first, so a day the app was closed for never strands an item. */
  today(today: string): TodayView
  get(planId: string, today: string): PlanDays | null
  /** Refuses done items, past days, and days outside the plan's 60-day limit. */
  move(itemId: string, day: string, index: number, today: string): boolean
  add(planId: string, saveId: string, day: string, index: number, today: string): boolean
  remove(itemId: string): boolean
  /** Removes the plan and its items. Its saves stay. */
  delete(planId: string): boolean
  planOf(itemId: string): string | null
  /** The plans holding the save, oldest first. */
  ofSave(saveId: string): { id: string; name: string }[]
  /** Every unfinished item in day then position order. */
  placements(planId: string): Placement[]
  /**
   * All or nothing: refuses unknown, done, repeated, or other-plan items, and days that are past
   * or after the end day. Each day keeps its done items first, then the placed ones in order.
   */
  arrange(planId: string, placements: Placement[], today: string): boolean
  /** Clears today's shown mark when the new time is still ahead, so it fires today. */
  setReminder(planId: string, time: string, nowTime: string): boolean
  markReminded(planId: string, today: string): void
  reminderRows(): { plan: Plan; remindedDay: string | null }[]
}

interface PlanRow {
  id: string
  name: string
  start_day: string
  end_day: string
  daily_minutes: number | null
  reminder_time: string
  reminded_day: string | null
  created_at: string
}

interface ItemRow {
  id: string
  plan_id: string
  save_id: string
  day: string
  done: number
  rolled_from: string | null
}

const isDay = (day: unknown): day is string =>
  typeof day === 'string' && DAY.test(day) && addDays(day, 0) === day

function toPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    name: row.name,
    startDay: row.start_day,
    endDay: row.end_day,
    dailyMinutes: row.daily_minutes,
    reminderTime: row.reminder_time,
    createdAt: row.created_at
  }
}

function valid(input: CreatePlanInput, today: string): boolean {
  const name = input.name.trim()
  if (!name || name.length > MAX_NAME) return false
  if (!isDay(input.startDay) || !isDay(input.endDay)) return false
  if (!isTime(input.reminderTime)) return false
  if (input.startDay < today) return false
  const span = daysBetween(input.startDay, input.endDay)
  if (span < 0 || span >= MAX_DAYS) return false
  const minutes = input.dailyMinutes
  if (minutes !== null && !(Number.isInteger(minutes) && minutes >= MIN_MINUTES)) return false
  if (minutes !== null && minutes > MAX_MINUTES) return false
  return input.saveIds.length > 0
}

export function createPlansRepo(
  db: Database.Database,
  saves: SavesRepo,
  now: () => Date = () => new Date()
): PlansRepo {
  const insertPlan = db.prepare(
    `INSERT INTO plans
       (id, name, start_day, end_day, daily_minutes, reminder_time, created_at, updated_at)
     VALUES (@id, @name, @startDay, @endDay, @dailyMinutes, @reminderTime, @at, @at)`
  )
  const insertItem = db.prepare(
    'INSERT INTO plan_items (id, plan_id, save_id, day, position) VALUES (?, ?, ?, ?, ?)'
  )
  const planById = db.prepare<[string], PlanRow>('SELECT * FROM plans WHERE id = ?')
  const setItemDone = db.prepare('UPDATE plan_items SET done = ?, done_at = ? WHERE id = ?')
  const pastItems = db.prepare<[string], ItemRow>(
    `SELECT * FROM plan_items WHERE done = 0 AND day < ? ORDER BY plan_id, day, position`
  )
  const lastPosition = db.prepare<[string, string], { last: number | null }>(
    'SELECT max(position) AS last FROM plan_items WHERE plan_id = ? AND day = ?'
  )
  const moveItem = db.prepare(
    'UPDATE plan_items SET day = ?, position = ?, rolled_from = coalesce(rolled_from, ?) WHERE id = ?'
  )
  const itemsOn = db.prepare<[string], ItemRow>(
    `SELECT i.* FROM plan_items i JOIN plans p ON p.id = i.plan_id
     WHERE i.day = ? ORDER BY p.created_at, p.rowid, i.position`
  )
  const runningPlans = db.prepare<[string], PlanRow & { left: number }>(
    `SELECT p.*, count(*) AS left FROM plans p JOIN plan_items i ON i.plan_id = p.id
     WHERE p.start_day <= ? AND i.done = 0
     GROUP BY p.id ORDER BY p.created_at, p.rowid`
  )

  const finishedRows = db.prepare<[], PlanRow & { last: string }>(
    `SELECT p.*, max(i.done_at) AS last FROM plans p JOIN plan_items i ON i.plan_id = p.id
     GROUP BY p.id HAVING min(i.done) = 1 ORDER BY p.created_at, p.rowid`
  )

  const itemById = db.prepare<[string], ItemRow>('SELECT * FROM plan_items WHERE id = ?')
  const planItems = db.prepare<[string], ItemRow>(
    'SELECT * FROM plan_items WHERE plan_id = ? ORDER BY day, position'
  )
  const dayIds = db.prepare<[string, string], { id: string }>(
    'SELECT id FROM plan_items WHERE plan_id = ? AND day = ? ORDER BY position'
  )
  const placeItem = db.prepare('UPDATE plan_items SET day = ?, position = ? WHERE id = ?')
  const setEnd = db.prepare('UPDATE plans SET end_day = ?, updated_at = ? WHERE id = ?')
  const deleteItem = db.prepare('DELETE FROM plan_items WHERE id = ?')
  const inPlan = db.prepare('SELECT 1 FROM plan_items WHERE plan_id = ? AND save_id = ?')
  const deletePlan = db.prepare('DELETE FROM plans WHERE id = ?')
  const plansOfSave = db.prepare<[string], { id: string; name: string }>(
    `SELECT p.id, p.name FROM plans p JOIN plan_items i ON i.plan_id = p.id
     WHERE i.save_id = ? ORDER BY p.created_at, p.rowid`
  )

  function placeable(plan: PlanRow, day: string, today: string): boolean {
    return (
      isDay(day) &&
      day >= today &&
      day >= plan.start_day &&
      (day <= plan.end_day || day <= today || daysBetween(plan.start_day, day) < MAX_DAYS)
    )
  }

  function renumber(planId: string, day: string): void {
    dayIds.all(planId, day).forEach((row, i) => placeItem.run(day, i, row.id))
  }

  /** Puts the item at `index` on `day`, closes the gap it left, and stretches the end day. */
  function place(plan: PlanRow, itemId: string, from: string, day: string, index: number): void {
    const ids = dayIds
      .all(plan.id, day)
      .map((row) => row.id)
      .filter((id) => id !== itemId)
    ids.splice(Math.min(Math.max(index, 0), ids.length), 0, itemId)
    ids.forEach((id, i) => placeItem.run(day, i, id))
    if (from !== day) renumber(plan.id, from)
    if (day > plan.end_day) setEnd.run(day, now().toISOString(), plan.id)
  }

  const move = db.transaction(
    (itemId: string, day: string, index: number, today: string): boolean => {
      const item = itemById.get(itemId)
      if (!item || item.done) return false
      const plan = planById.get(item.plan_id)!
      if (!placeable(plan, day, today)) return false
      place(plan, itemId, item.day, day, index)
      return true
    }
  )

  const add = db.transaction(
    (planId: string, saveId: string, day: string, index: number, today: string): boolean => {
      const plan = planById.get(planId)
      if (!plan || !saves.get(saveId) || inPlan.get(planId, saveId)) return false
      if (!placeable(plan, day, today)) return false
      const itemId = randomUUID()
      insertItem.run(itemId, planId, saveId, day, Number.MAX_SAFE_INTEGER)
      place(plan, itemId, day, day, index)
      return true
    }
  )

  const remove = db.transaction((itemId: string): boolean => {
    const item = itemById.get(itemId)
    if (!item) return false
    deleteItem.run(itemId)
    renumber(item.plan_id, item.day)
    return true
  })

  const arrange = db.transaction(
    (planId: string, placements: Placement[], today: string): boolean => {
      const plan = planById.get(planId)
      if (!plan) return false
      const seen = new Set<string>()
      for (const { itemId, day } of placements) {
        const item = itemById.get(itemId)
        if (!item || item.plan_id !== planId || item.done || seen.has(itemId)) return false
        if (!placeable(plan, day, today) || day > plan.end_day) return false
        seen.add(itemId)
      }
      const touched = new Set<string>()
      for (const { itemId } of placements) touched.add(itemById.get(itemId)!.day)
      const placed = new Map<string, string[]>()
      for (const { itemId, day } of placements) {
        touched.add(day)
        placed.set(day, [...(placed.get(day) ?? []), itemId])
      }
      for (const day of touched) {
        const stay = planItems
          .all(planId)
          .filter((row) => row.day === day && !seen.has(row.id))
          .sort((a, b) => b.done - a.done)
        ;[...stay.map((row) => row.id), ...(placed.get(day) ?? [])].forEach((id, i) =>
          placeItem.run(day, i, id)
        )
      }
      return true
    }
  )

  const allPlans = db.prepare<[], PlanRow>('SELECT * FROM plans ORDER BY created_at, rowid')
  const setTime = db.prepare(
    `UPDATE plans SET reminder_time = ?, updated_at = ?,
       reminded_day = CASE WHEN ? THEN NULL ELSE reminded_day END
     WHERE id = ?`
  )
  const setReminded = db.prepare('UPDATE plans SET reminded_day = ? WHERE id = ?')

  function create(input: CreatePlanInput): CreatePlanResult {
    if (!valid(input, localDay(now()))) return { ok: false, error: 'invalid' }
    const ids = [...new Set(input.saveIds)]
    const picked = ids.map((id) => saves.get(id))
    if (picked.some((save) => !save)) return { ok: false, error: 'invalid' }

    const dayCount = daysBetween(input.startDay, input.endDay) + 1
    const indexes =
      input.dailyMinutes === null
        ? spreadByCount(ids.length, dayCount)
        : spreadByTime(
            picked.map((save) => itemMinutes(save!.durationSeconds).minutes),
            dayCount,
            input.dailyMinutes
          )
    const lastIndex = Math.max(dayCount - 1, ...indexes)
    if (lastIndex >= MAX_DAYS) return { ok: false, error: 'invalid' }
    const lastDay = addDays(input.startDay, lastIndex)
    const plan: Plan = {
      id: randomUUID(),
      name: input.name.trim(),
      startDay: input.startDay,
      endDay: lastDay,
      dailyMinutes: input.dailyMinutes,
      reminderTime: input.reminderTime,
      createdAt: now().toISOString()
    }
    try {
      db.transaction(() => {
        insertPlan.run({ ...plan, at: plan.createdAt })
        const positions = new Map<number, number>()
        ids.forEach((saveId, i) => {
          const position = positions.get(indexes[i]) ?? 0
          positions.set(indexes[i], position + 1)
          insertItem.run(
            randomUUID(),
            plan.id,
            saveId,
            addDays(plan.startDay, indexes[i]),
            position
          )
        })
      })()
    } catch (error) {
      console.error('Creating a plan failed:', error)
      return { ok: false, error: 'failed' }
    }
    return { ok: true, plan }
  }

  const rollForward = db.transaction((today: string) => {
    const next = new Map<string, number>()
    for (const item of pastItems.all(today)) {
      const position =
        next.get(item.plan_id) ?? (lastPosition.get(item.plan_id, today)?.last ?? -1) + 1
      next.set(item.plan_id, position + 1)
      moveItem.run(today, position, item.day, item.id)
    }
  })

  function toItem(row: ItemRow): TodayItem | null {
    const save = saves.get(row.save_id)
    if (!save) return null
    const { minutes, guessed } = itemMinutes(save.durationSeconds)
    return { id: row.id, save, done: row.done === 1, minutes, guessed, rolledFrom: row.rolled_from }
  }

  function toFinished(row: PlanRow & { last: string }): FinishedPlan {
    const items = planItems
      .all(row.id)
      .map(toItem)
      .filter((item): item is TodayItem => item !== null)
    return {
      plan: toPlan(row),
      startDay: row.start_day,
      finishDay: localDay(new Date(row.last)),
      saves: items.length,
      minutes: items.reduce((sum, item) => sum + item.minutes, 0),
      guessed: items.some((item) => item.guessed)
    }
  }

  function today(day: string): TodayView {
    rollForward(day)
    const byPlan = new Map<string, TodayPlan>()
    for (const row of itemsOn.all(day)) {
      const item = toItem(row)
      if (!item) continue
      let entry = byPlan.get(row.plan_id)
      if (!entry) {
        const plan = toPlan(planById.get(row.plan_id)!)
        const last = plan.endDay > day ? plan.endDay : day
        entry = {
          plan,
          dayNumber: daysBetween(plan.startDay, day) + 1,
          dayCount: daysBetween(plan.startDay, last) + 1,
          items: []
        }
        byPlan.set(row.plan_id, entry)
      }
      entry.items.push(item)
    }
    return {
      day,
      plans: [...byPlan.values()],
      tomorrow: itemsOn
        .all(addDays(day, 1))
        .map(toItem)
        .filter((item): item is TodayItem => item !== null),
      running: runningPlans.all(day).map((row) => ({ plan: toPlan(row), left: row.left })),
      finished: finishedRows.all().map(toFinished)
    }
  }

  function get(planId: string, day: string): PlanDays | null {
    rollForward(day)
    const row = planById.get(planId)
    if (!row) return null
    const rows = planItems.all(planId)
    const last = [row.end_day, day, ...rows.map((item) => item.day)].reduce((a, b) =>
      a > b ? a : b
    )
    const days: PlanDay[] = Array.from(
      { length: daysBetween(row.start_day, last) + 1 },
      (_, i) => ({
        day: addDays(row.start_day, i),
        items: []
      })
    )
    for (const item of rows) {
      const entry = toItem(item)
      if (entry) days[daysBetween(row.start_day, item.day)]?.items.push(entry)
    }
    const finished = finishedRows.all().find((entry) => entry.id === planId)
    return { plan: toPlan(row), days, finished: finished ? toFinished(finished) : null }
  }

  return {
    create,
    get,
    move,
    add,
    remove,
    delete: (planId) => deletePlan.run(planId).changes > 0,
    planOf: (itemId) => itemById.get(itemId)?.plan_id ?? null,
    ofSave: (saveId) => plansOfSave.all(saveId),
    placements: (planId) =>
      planItems
        .all(planId)
        .filter((row) => !row.done)
        .map((row) => ({ itemId: row.id, day: row.day })),
    arrange,
    setReminder(planId, time, nowTime) {
      if (!isTime(time)) return false
      const ahead = time > nowTime ? 1 : 0
      return setTime.run(time, now().toISOString(), ahead, planId).changes > 0
    },
    markReminded(planId, today) {
      setReminded.run(today, planId)
    },
    reminderRows: () =>
      allPlans.all().map((row) => ({ plan: toPlan(row), remindedDay: row.reminded_day })),
    setDone(itemId, done) {
      setItemDone.run(done ? 1 : 0, done ? now().toISOString() : null, itemId)
    },
    rollForward,
    today
  }
}
