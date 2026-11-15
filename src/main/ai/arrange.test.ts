import { describe, expect, it } from 'vitest'
import type { PlanDays, Save, TodayItem } from '@shared/types'
import { arrangeable, buildArrangeRequest, parseArrangement } from './arrange'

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
      ]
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
