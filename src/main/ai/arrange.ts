import { addDays, weekdayLong } from '@shared/days'
import { itemMinutes } from '@shared/spread'
import type { ArrangeResult, Placement, PlanDays, TodayItem } from '@shared/types'
import type { PlansRepo } from '../db/plans'
import type { Fetcher } from '../extract/types'
import { GEMINI_ARRANGE_MODEL, GeminiKeyRejected, GeminiRateLimited, generateJson } from './gemini'
import type { KeyStore } from './keyStore'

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
    const name = item.save.title ?? item.save.caption ?? item.save.summary ?? 'Untitled'
    return `- i${i + 1}: ${name}. Note: ${note}. Length: ${length}.`
  })
  const user = [
    `Instruction: ${instruction}`,
    '',
    "The plan's days:",
    ...days.map((day) => `- ${day} (${weekdayLong(day)})`),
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

export const MAX_INSTRUCTION = 300

const samePlacements = (a: Placement[], b: Placement[]): boolean =>
  a.length === b.length && a.every((p, i) => p.itemId === b[i].itemId && p.day === b[i].day)
const MAX_ITEMS = 100

export interface Arranger {
  arrange(planId: string, instruction: string): Promise<ArrangeResult>
  /** Cancels a running arrange for the plan. The plan stays as it was. */
  stop(planId: string): void
  /** Puts back the plan's last arrangement. False when there is none to undo. */
  undo(planId: string): boolean
}

export function createArranger(deps: {
  keys: KeyStore
  fetch: Fetcher
  plans: PlansRepo
  today: () => string
}): Arranger {
  const { keys, fetch, plans, today } = deps
  const running = new Map<string, AbortController>()
  const snapshots = new Map<string, Placement[]>()

  function stop(planId: string): void {
    running.get(planId)?.abort()
    running.delete(planId)
  }

  async function arrange(planId: string, instruction: string): Promise<ArrangeResult> {
    const text = instruction.trim()
    if (!text || text.length > MAX_INSTRUCTION) return { ok: false, error: 'invalid' }
    const plan = plans.get(planId, today())
    if (!plan) return { ok: false, error: 'nothing' }
    const { items, days } = arrangeable(plan, today())
    if (items.length < 2 || days.length < 2) return { ok: false, error: 'nothing' }
    if (items.length > MAX_ITEMS) return { ok: false, error: 'too_many' }
    const key = keys.get()
    if (!key) return { ok: false, error: 'no_key' }

    stop(planId)
    const controller = new AbortController()
    running.set(planId, controller)
    const snapshot = plans.placements(planId)
    const request = buildArrangeRequest(items, days, text)
    try {
      const answer = await generateJson({
        key,
        model: GEMINI_ARRANGE_MODEL,
        system: request.system,
        user: request.user,
        schema: request.schema,
        fetch,
        signal: controller.signal
      })
      if (controller.signal.aborted) return { ok: false, error: 'stopped' }
      if (!samePlacements(plans.placements(planId), snapshot))
        return { ok: false, error: 'invalid' }
      const placements = answer === null ? null : parseArrangement(answer, request)
      if (!placements || !plans.arrange(planId, placements, today())) {
        return { ok: false, error: 'invalid' }
      }
      snapshots.set(planId, snapshot)
      return { ok: true }
    } catch (error) {
      if (controller.signal.aborted) return { ok: false, error: 'stopped' }
      if (error instanceof GeminiKeyRejected) {
        keys.markRejected()
        return { ok: false, error: 'key_rejected' }
      }
      if (error instanceof GeminiRateLimited) return { ok: false, error: 'busy' }
      return { ok: false, error: 'offline' }
    } finally {
      if (running.get(planId) === controller) running.delete(planId)
    }
  }

  function undo(planId: string): boolean {
    const snapshot = snapshots.get(planId)
    if (!snapshot) return false
    snapshots.delete(planId)
    const open = new Set(plans.placements(planId).map((p) => p.itemId))
    return plans.arrange(
      planId,
      snapshot.filter((p) => open.has(p.itemId)),
      today()
    )
  }

  return { arrange, stop, undo }
}
