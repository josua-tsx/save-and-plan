import { addDays, weekdayShort } from '@shared/days'
import { saveName } from '@shared/names'
import { itemMinutes } from '@shared/spread'
import type { Placement, PlanDays, TodayItem } from '@shared/types'

export interface ArrangeRequest {
  system: string
  user: string
  schema: object
  /** Short keys i1, i2, … to item IDs, so Gemini never sees an ID. */
  keys: Map<string, string>
  days: string[]
}

const SYSTEM =
  "You arrange saved items into the days of a plan. Give every item exactly one day from the plan's days. Follow the user's instruction."

const WEEKDAYS: Record<string, string> = {
  Sun: 'Sunday',
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday'
}

/** Unfinished items in day then position order, and the days from today on. */
export function arrangeable(plan: PlanDays, today: string): { items: TodayItem[]; days: string[] } {
  const items = plan.days.flatMap((day) => day.items.filter((item) => !item.done))
  const days: string[] = []
  const { startDay, endDay } = plan.plan
  for (let day = today > startDay ? today : startDay; day <= endDay; day = addDays(day, 1)) {
    days.push(day)
  }
  return { items, days }
}

export function buildArrangeRequest(
  items: TodayItem[],
  days: string[],
  instruction: string
): ArrangeRequest {
  const keys = new Map(items.map((item, i) => [`i${i + 1}`, item.id]))
  const lines = items.map((item, i) => {
    const { minutes, guessed } = itemMinutes(item.save.durationSeconds)
    const note = item.save.note.trim() || 'none'
    const length = guessed ? 'unknown' : `${minutes} minutes`
    return `- i${i + 1}: ${saveName(item.save)}. Note: ${note}. Length: ${length}.`
  })
  const user = [
    `Instruction: ${instruction}`,
    '',
    "The plan's days:",
    ...days.map((day) => `- ${day} (${WEEKDAYS[weekdayShort(day)]})`),
    '',
    'Items:',
    ...lines
  ].join('\n')
  const required = [...keys.keys()]
  const schema = {
    type: 'object',
    properties: Object.fromEntries(required.map((key) => [key, { type: 'string', enum: days }])),
    required,
    additionalProperties: false
  }
  return { system: SYSTEM, user, schema, keys, days }
}

/** Every item placed on one of the request's days, or null. */
export function parseArrangement(content: string, request: ArrangeRequest): Placement[] | null {
  let answer: unknown
  try {
    answer = JSON.parse(content)
  } catch {
    return null
  }
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) return null
  const entries = answer as Record<string, unknown>
  if (Object.keys(entries).some((key) => !request.keys.has(key))) return null
  const placements: Placement[] = []
  for (const [key, itemId] of request.keys) {
    const day = entries[key]
    if (typeof day !== 'string' || !request.days.includes(day)) return null
    placements.push({ itemId, day })
  }
  return placements
}
