import { describe, expect, it } from 'vitest'
import type { Platform, Save } from '@shared/types'
import { displayUrl, formatSaveDate, groupBySource } from './format'

function save(id: string, platform: Platform): Save {
  return {
    id,
    kind: 'link',
    url: `https://example.com/${id}`,
    platform,
    note: '',
    title: null,
    author: null,
    caption: null,
    durationSeconds: null,
    thumbnailPath: null,
    screenshotPath: null,
    status: 'ready',
    done: false,
    createdAt: '2026-11-14T00:00:00.000Z',
    updatedAt: '2026-11-14T00:00:00.000Z'
  }
}

describe('displayUrl', () => {
  it('drops the scheme, www, and a trailing slash', () => {
    expect(displayUrl('https://www.youtube.com/watch?v=abc')).toBe('youtube.com/watch?v=abc')
    expect(displayUrl('http://example.com/')).toBe('example.com')
  })
})

describe('formatSaveDate', () => {
  const now = new Date(2026, 10, 15)

  it('leaves out the year in the current year', () => {
    expect(formatSaveDate(new Date(2026, 10, 8).toISOString(), now)).toBe('Nov 8')
  })

  it('shows the year otherwise', () => {
    expect(formatSaveDate(new Date(2025, 0, 3).toISOString(), now)).toBe('Jan 3, 2025')
  })
})

describe('groupBySource', () => {
  it('orders sources by count and keeps saves newest first', () => {
    const sources = groupBySource([
      save('a', 'facebook'),
      save('b', 'youtube'),
      save('c', 'youtube'),
      save('d', 'other')
    ])
    expect(sources.map((s) => [s.platform, s.count])).toEqual([
      ['youtube', 2],
      ['facebook', 1],
      ['other', 1]
    ])
    expect(sources[0].saves.map((s) => s.id)).toEqual(['b', 'c'])
  })

  it('returns nothing for an empty library', () => {
    expect(groupBySource([])).toEqual([])
  })
})
