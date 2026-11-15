import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanDays, Save, TodayItem } from '@shared/types'
import { openDatabase } from '../db/database'
import { createPlansRepo, type PlansRepo } from '../db/plans'
import { createSavesRepo } from '../db/saves'
import type { Fetcher } from '../extract/types'
import {
  arrangeable,
  buildArrangeRequest,
  createArranger,
  parseArrangement,
  type Arranger
} from './arrange'
import type { KeyStore } from './keyStore'

function save(overrides: Partial<Save> = {}): Save {
  return {
    id: `save-${Math.random()}`,
    kind: 'link',
    url: 'https://example.com/watch',
    platform: 'other',
    note: '',
    title: 'A video',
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
    createdAt: '2026-11-15T09:00:00.000Z',
    updatedAt: '2026-11-15T09:00:00.000Z',
    ...overrides
  }
}

function item(
  id: string,
  overrides: Partial<TodayItem> = {},
  saveOverrides: Partial<Save> = {}
): TodayItem {
  const s = save(saveOverrides)
  return { id, save: s, done: false, minutes: 15, guessed: true, rolledFrom: null, ...overrides }
}

const items = (n: number): TodayItem[] => Array.from({ length: n }, (_, i) => item(`item-${i}`))

describe('arrangeable', () => {
  it('arrangeable skips done items and past days', () => {
    const plan: PlanDays = {
      plan: {
        id: 'p',
        name: 'Week',
        startDay: '2026-11-14',
        endDay: '2026-11-19',
        dailyMinutes: null,
        reminderTime: '09:00',
        createdAt: ''
      },
      days: [
        { day: '2026-11-14', items: [item('a', { done: true })] },
        { day: '2026-11-15', items: [item('b')] },
        { day: '2026-11-16', items: [item('c')] }
      ],
      finished: null
    }
    const result = arrangeable(plan, '2026-11-15')
    expect(result.items.map((i) => i.id)).toEqual(['b', 'c'])
    expect(result.days).toEqual([
      '2026-11-15',
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19'
    ])
  })
})

describe('buildArrangeRequest', () => {
  it('the schema requires a day for every item', () => {
    const days = ['2026-11-16', '2026-11-17']
    const request = buildArrangeRequest(items(3), days, 'spread them out')
    const schema = request.schema as {
      required: string[]
      additionalProperties: boolean
      properties: Record<string, { type: string; enum: string[] }>
    }
    expect(schema.required).toEqual(['i1', 'i2', 'i3'])
    expect(schema.additionalProperties).toBe(false)
    for (const key of schema.required) {
      expect(schema.properties[key]).toEqual({ type: 'string', enum: days })
    }
    expect([...request.keys.entries()]).toEqual([
      ['i1', 'item-0'],
      ['i2', 'item-1'],
      ['i3', 'item-2']
    ])
  })

  it('the instruction is sent as text', () => {
    const instruction = ('say "hi"\nthen ' + 'x'.repeat(300)).slice(0, 300)
    const request = buildArrangeRequest(items(1), ['2026-11-16'], instruction)
    expect(request.user).toContain(instruction)
    expect(request.user).toContain('- 2026-11-16 (Monday)')
    expect(() => JSON.stringify(request)).not.toThrow()
  })

  it('items carry title, note, and length only', () => {
    const one = item(
      'item-x',
      {},
      { id: 'save-secret', title: 'Cooking basics', durationSeconds: 720, note: 'for Sunday' }
    )
    const unknown = item('item-y', {}, { title: 'No length' })
    const request = buildArrangeRequest([one, unknown], ['2026-11-16'], 'go')
    expect(request.user).toContain('- i1: Cooking basics. Note: for Sunday. Length: 12 minutes.')
    expect(request.user).toContain('- i2: No length. Note: none. Length: unknown.')
    expect(request.user).not.toContain('example.com')
    expect(request.user).not.toContain('save-secret')
    expect(request.user).not.toContain('item-x')
  })
})

describe('buildArrangeRequest without a title', () => {
  it('an untitled save sends no part of its URL', () => {
    const bare = item('item-z', {}, { title: null, url: 'https://example.com/p?token=abc' })
    const request = buildArrangeRequest([bare], ['2026-11-16'], 'go')
    expect(request.user).toContain('- i1: Untitled.')
    expect(request.user).not.toContain('example.com')
    expect(request.user).not.toContain('token')
  })
})

describe('parseArrangement', () => {
  const days = ['2026-11-16', '2026-11-17']
  const request = buildArrangeRequest(items(2), days, 'go')

  it('parseArrangement accepts a full answer', () => {
    expect(parseArrangement('{"i2":"2026-11-16","i1":"2026-11-17"}', request)).toEqual([
      { itemId: 'item-0', day: '2026-11-17' },
      { itemId: 'item-1', day: '2026-11-16' }
    ])
  })

  it("parseArrangement refuses a missing or unknown key, a non-string day, a day outside the plan, and text that isn't JSON", () => {
    expect(parseArrangement('{"i1":"2026-11-16"}', request)).toBeNull()
    expect(
      parseArrangement('{"i1":"2026-11-16","i2":"2026-11-16","i3":"2026-11-16"}', request)
    ).toBeNull()
    expect(parseArrangement('{"i1":"2026-11-16","i2":3}', request)).toBeNull()
    expect(parseArrangement('{"i1":"2026-11-16","i2":"2026-11-30"}', request)).toBeNull()
    expect(parseArrangement('not json', request)).toBeNull()
    expect(parseArrangement('["2026-11-16"]', request)).toBeNull()
  })
})

describe('createArranger', () => {
  const TODAY = '2026-11-15'
  let plans: PlansRepo
  let planId: string
  let rejected: boolean

  const keyStore = (key: string | null): KeyStore => ({
    get: () => key,
    set: () => {},
    clear: () => {},
    markRejected: () => {
      rejected = true
    },
    state: () => ({ set: key !== null, rejected })
  })
  const reply = (status: number, text?: string): Fetcher =>
    vi.fn<Fetcher>(
      async () =>
        new Response(
          JSON.stringify(
            text === undefined
              ? { error: {} }
              : { candidates: [{ content: { parts: [{ text }] } }] }
          ),
          { status }
        )
    )
  const arranger = (fetch: Fetcher, key: string | null = 'k'): Arranger =>
    createArranger({ keys: keyStore(key), fetch, plans, today: () => TODAY })

  function makePlan(count: number): string {
    const db = openDatabase(':memory:')
    const saves = createSavesRepo(db)
    plans = createPlansRepo(db, saves, () => new Date(2026, 10, 15, 9))
    const saveIds = Array.from({ length: count }, (_, i) => {
      const r = saves.createLink({ url: `https://example.com/${i}`, note: '' })
      if (!r.ok) throw new Error('save failed')
      return r.save.id
    })
    const r = plans.create({
      name: 'Week',
      startDay: TODAY,
      endDay: '2026-11-17',
      dailyMinutes: null,
      reminderTime: '09:00',
      saveIds
    })
    if (!r.ok) throw new Error('plan failed')
    return r.plan.id
  }

  beforeEach(() => {
    rejected = false
    planId = makePlan(2)
  })

  it("arranges the plan from Gemini's answer", async () => {
    const [a, b] = plans.placements(planId)
    const fetch = reply(200, '{"i1":"2026-11-17","i2":"2026-11-17"}')
    expect(await arranger(fetch).arrange(planId, 'put them on Tuesday')).toEqual({ ok: true })
    expect(plans.placements(planId)).toEqual([
      { itemId: a.itemId, day: '2026-11-17' },
      { itemId: b.itemId, day: '2026-11-17' }
    ])
  })

  it('no key is no_key and makes no request', async () => {
    const fetch = reply(200, '{}')
    expect(await arranger(fetch, null).arrange(planId, 'go')).toEqual({
      ok: false,
      error: 'no_key'
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a 429 is busy and changes nothing', async () => {
    const before = plans.placements(planId)
    expect(await arranger(reply(429)).arrange(planId, 'go')).toEqual({
      ok: false,
      error: 'busy'
    })
    expect(plans.placements(planId)).toEqual(before)
  })

  it('a rejected key is key_rejected and marks the store', async () => {
    expect(await arranger(reply(403)).arrange(planId, 'go')).toEqual({
      ok: false,
      error: 'key_rejected'
    })
    expect(rejected).toBe(true)
  })

  it('an answer missing an item is invalid and changes nothing', async () => {
    const before = plans.placements(planId)
    expect(await arranger(reply(200, '{"i1":"2026-11-17"}')).arrange(planId, 'go')).toEqual({
      ok: false,
      error: 'invalid'
    })
    expect(plans.placements(planId)).toEqual(before)
  })

  it('an empty or long instruction is invalid', async () => {
    const fetch = reply(200, '{}')
    const a = arranger(fetch)
    expect(await a.arrange(planId, '   ')).toEqual({ ok: false, error: 'invalid' })
    expect(await a.arrange(planId, 'x'.repeat(301))).toEqual({ ok: false, error: 'invalid' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a plan edited during the request is left as edited', async () => {
    const [first] = plans.placements(planId)
    let release: () => void = () => {}
    const fetch: Fetcher = async () => {
      await new Promise<void>((resolve) => (release = resolve))
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"i1":"2026-11-15","i2":"2026-11-15"}' }] } }]
        })
      )
    }
    const pending = arranger(fetch).arrange(planId, 'go')
    await new Promise((resolve) => setTimeout(resolve, 0))
    plans.move(first.itemId, '2026-11-17', 0, TODAY)
    const edited = plans.placements(planId)
    release()
    expect(await pending).toEqual({ ok: false, error: 'invalid' })
    expect(plans.placements(planId)).toEqual(edited)
  })

  it('stop leaves the plan alone', async () => {
    const before = plans.placements(planId)
    const fetch: Fetcher = (_url, init) =>
      new Promise((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      )
    const a = arranger(fetch)
    const pending = a.arrange(planId, 'go')
    a.stop(planId)
    expect(await pending).toEqual({ ok: false, error: 'stopped' })
    expect(plans.placements(planId)).toEqual(before)
  })

  it('undo puts every item back', async () => {
    const before = plans.get(planId, TODAY)
    const a = arranger(reply(200, '{"i1":"2026-11-17","i2":"2026-11-17"}'))
    expect(a.undo(planId)).toBe(false)
    await a.arrange(planId, 'go')
    expect(a.undo(planId)).toBe(true)
    expect(plans.get(planId, TODAY)).toEqual(before)
    expect(a.undo(planId)).toBe(false)
  })

  it('a one-item plan is nothing to arrange', async () => {
    planId = makePlan(1)
    const fetch = reply(200, '{}')
    expect(await arranger(fetch).arrange(planId, 'go')).toEqual({
      ok: false,
      error: 'nothing'
    })
    expect(await arranger(fetch).arrange('missing', 'go')).toEqual({
      ok: false,
      error: 'nothing'
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
