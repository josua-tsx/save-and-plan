import { expect, test } from 'vitest'
import type { Save } from '@shared/types'
import { buildSearchText } from './searchText'

const save = (fields: Partial<Save>): Save => ({
  id: 'a',
  kind: 'link',
  url: null,
  platform: 'other',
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
  ...fields
})

test('buildSearchText orders and caps fields', () => {
  const text = buildSearchText(
    save({
      imageDescription: 'A phone showing captions.',
      extractedText: 'AUTO CAPTIONS',
      caption: 'try this',
      author: 'Ali',
      summary: 'A caption tool.',
      tags: ['captions', 'video'],
      note: 'captions follow the speaker',
      title: 'CapCut tips'
    })
  )
  expect(text).toBe(
    [
      'Title: CapCut tips',
      'Note: captions follow the speaker',
      'Tags: captions, video',
      'Summary: A caption tool.',
      'Author: Ali',
      'Caption: try this',
      'Text in image: AUTO CAPTIONS',
      'Image: A phone showing captions.'
    ].join('\n')
  )
  expect(buildSearchText(save({ note: '  ', title: 'Only' }))).toBe('Title: Only')
  expect(buildSearchText(save({}))).toBe('')
  expect(buildSearchText(save({ extractedText: 'x'.repeat(9000) }))).toHaveLength(8000)
})
