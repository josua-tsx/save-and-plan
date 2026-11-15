import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import { addDays, daysBetween, localDay } from '@shared/days'
import { itemMinutes, spreadByCount, spreadByTime } from '@shared/spread'
import type {
  CreatePlanInput,
  CreatePlanResult,
  Plan,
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
}

interface PlanRow {
  id: string
  name: string
  start_day: string
  end_day: string
  daily_minutes: number | null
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
    createdAt: row.created_at
  }
}

function valid(input: CreatePlanInput, today: string): boolean {
  const name = input.name.trim()
  if (!name || name.length > MAX_NAME) return false
  if (!isDay(input.startDay) || !isDay(input.endDay)) return false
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
    `INSERT INTO plans (id, name, start_day, end_day, daily_minutes, created_at, updated_at)
     VALUES (@id, @name, @startDay, @endDay, @dailyMinutes, @at, @at)`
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
      running: runningPlans.all(day).map((row) => ({ plan: toPlan(row), left: row.left }))
    }
  }

  return {
    create,
    setDone(itemId, done) {
      setItemDone.run(done ? 1 : 0, done ? now().toISOString() : null, itemId)
    },
    rollForward,
    today
  }
}
