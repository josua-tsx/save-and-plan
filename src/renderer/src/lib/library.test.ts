import { describe, expect, it } from 'vitest'
import type { Save } from '@shared/types'
import { emptyMessage, filterSaves, type LibraryFilter } from './library'

function save(id: string, overrides: Partial<Save> = {}): Save {
  return {
    id,
    kind: 'link',
    url: `https://example.com/${id}`,
    platform: 'youtube',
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
    createdAt: '2026-11-15T00:00:00.000Z',
    updatedAt: '2026-11-15T00:00:00.000Z',
    ...overrides
  }
}

const ANY: LibraryFilter = { query: '', status: 'any', platform: null, folderId: null }
const ids = (saves: Save[]): string[] => saves.map((s) => s.id)

describe('filterSaves', () => {
  const saves = [
    save('a'),
    save('b', { platform: 'tiktok', done: true }),
    save('c', { platform: 'tiktok' })
  ]

  it('no query keeps the list order and applies filters', () => {
    expect(ids(filterSaves(saves, ANY, null))).toEqual(['a', 'b', 'c'])
    expect(ids(filterSaves(saves, { ...ANY, platform: 'tiktok' }, null))).toEqual(['b', 'c'])
    expect(ids(filterSaves(saves, { ...ANY, status: 'done' }, null))).toEqual(['b'])
  })

  it('a query keeps ranked saves in ranked order', () => {
    const filter = { ...ANY, query: 'adobo' }
    expect(ids(filterSaves(saves, filter, ['c', 'a', 'gone']))).toEqual(['c', 'a'])
    expect(filterSaves(saves, filter, [])).toEqual([])
  })

  it('status and source filters apply to search results', () => {
    const filter: LibraryFilter = { ...ANY, query: 'adobo', status: 'not_done', platform: 'tiktok' }
    expect(ids(filterSaves(saves, filter, ['b', 'a', 'c']))).toEqual(['c'])
  })
})

describe('folder filter', () => {
  it('keeps the folder saves from any source', () => {
    const saves = [
      save('a', { folderIds: ['r'] }),
      save('b', { platform: 'tiktok', folderIds: ['r', 't'] }),
      save('c', { folderIds: ['t'] })
    ]
    expect(ids(filterSaves(saves, { ...ANY, folderId: 'r' }, null))).toEqual(['a', 'b'])
    expect(ids(filterSaves(saves, { ...ANY, folderId: 't' }, ['c', 'a', 'b']))).toEqual(['c', 'b'])
  })

  it('an empty folder says how to fill it', () => {
    expect(emptyMessage({ ...ANY, folderId: 'r' }, 3, '⌃⌥S')).toBe(
      'Nothing in this folder yet. Right-click a save to add it.'
    )
    expect(emptyMessage({ ...ANY, folderId: 'r', query: 'x' }, 3, '⌃⌥S')).toBe(
      'No saves match. Try other words or another filter.'
    )
  })
})

describe('planned filters', () => {
  it('planned and not planned filters', () => {
    const saves = [save('a', { planned: true }), save('b'), save('c', { planned: true })]
    expect(ids(filterSaves(saves, { ...ANY, status: 'planned' }, null))).toEqual(['a', 'c'])
    expect(ids(filterSaves(saves, { ...ANY, status: 'not_planned' }, null))).toEqual(['b'])
  })
})

describe('emptyMessage', () => {
  it('no matches reads differently from an empty library', () => {
    expect(emptyMessage(ANY, 0, '⌃⌥S')).toBe('No saves yet. Copy a link and press ⌃⌥S.')
    expect(emptyMessage({ ...ANY, query: 'x' }, 3, '⌃⌥S')).toBe(
      'No saves match. Try other words or another filter.'
    )
    expect(emptyMessage({ ...ANY, status: 'done' }, 3, '⌃⌥S')).toBe(
      'No saves match. Try other words or another filter.'
    )
  })
})
