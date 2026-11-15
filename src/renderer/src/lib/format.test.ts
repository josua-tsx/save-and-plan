import { describe, expect, it } from 'vitest'
import type { Platform, Save } from '@shared/types'
import {
  displayUrl,
  formatDuration,
  formatSaveDate,
  groupBySource,
  mediaUrl,
  photoOf
} from './format'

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
    extractedText: null,
    imageDescription: null,
    summary: null,
    tags: [],
    status: 'ready',
    done: false,
    planned: false,
    folderIds: [],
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

describe('formatDuration', () => {
  it('rounds to whole minutes, at least one', () => {
    expect(formatDuration(213)).toBe('4 min')
    expect(formatDuration(20)).toBe('1 min')
    expect(formatDuration(1080)).toBe('18 min')
  })
})

describe('mediaUrl', () => {
  it('points at the sap-media scheme', () => {
    expect(mediaUrl('thumbnails/a.jpg')).toBe('sap-media://local/thumbnails/a.jpg')
  })
})

describe('photoOf', () => {
  it('prefers the screenshot over the thumbnail', () => {
    const both = { ...save('a', 'instagram'), thumbnailPath: 't.jpg', screenshotPath: 's.png' }
    expect(photoOf(both)).toBe('s.png')
    expect(photoOf({ ...both, screenshotPath: null })).toBe('t.jpg')
    expect(photoOf(save('b', 'other'))).toBeNull()
  })
})
