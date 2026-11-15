import { describe, expect, it } from 'vitest'
import type { Save } from '@shared/types'
import { spreadByCount, spreadByTime } from '@shared/spread'
import { formatMinutes, overflowNote, previewDays } from './planCopy'

function save(id: string, durationSeconds: number | null = null): Save {
  return {
    id,
    kind: 'link',
    url: `https://example.com/${id}`,
    platform: 'youtube',
    note: '',
    title: id,
    author: null,
    caption: null,
    durationSeconds,
    thumbnailPath: null,
    screenshotPath: null,
    extractedText: null,
    imageDescription: null,
    summary: null,
    tags: [],
    status: 'ready',
    done: false,
    planned: false,
    createdAt: '2026-11-15T00:00:00.000Z',
    updatedAt: '2026-11-15T00:00:00.000Z'
  }
}

describe('sheet copy', () => {
  it('minutes read as the design copy says', () => {
    expect(formatMinutes(18, false)).toBe('18 min')
    expect(formatMinutes(15, true)).toBe('about 15 min')
  })

  it('preview matches the main process spread', () => {
    const saves = ['a', 'b', 'c', 'd'].map((id) => save(id))
    const byCount = previewDays(saves, '2026-11-15', '2026-11-21', null)
    expect(byCount).toHaveLength(7)
    const indexes = spreadByCount(4, 7)
    saves.forEach((s, i) => {
      expect(byCount[indexes[i]].saves).toContain(s)
    })
    expect(byCount[0]).toMatchObject({ day: '2026-11-15', minutes: 15 })

    const timed = [save('x', 2400), save('y', 2400), save('z', 2400)]
    const byTime = previewDays(timed, '2026-11-15', '2026-11-16', 45)
    expect(byTime.map((d) => d.day)).toEqual(['2026-11-15', '2026-11-16', '2026-11-17'])
    expect(spreadByTime([40, 40, 40], 2, 45)).toEqual([0, 1, 2])
    expect(byTime.map((d) => d.saves.map((s) => s.id))).toEqual([['x'], ['y'], ['z']])
    expect(byTime[0].minutes).toBe(40)
  })

  it('overflow is named', () => {
    expect(overflowNote(0)).toBeNull()
    expect(overflowNote(1)).toBe('Runs 1 day past your end date')
    expect(overflowNote(2)).toBe('Runs 2 days past your end date')
  })
})
