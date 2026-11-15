import { expect, test, vi } from 'vitest'
import { saveMenuTemplate } from './saveMenu'

const actions = (): Parameters<typeof saveMenuTemplate>[1] => ({
  openOriginal: vi.fn(),
  edit: vi.fn(),
  remove: vi.fn()
})

test('a link save offers open, edit, and delete', () => {
  const act = actions()
  const items = saveMenuTemplate({ hasLink: true }, act)
  expect(items.map((item) => item.label ?? item.type)).toEqual([
    'Open original',
    'separator',
    'Edit…',
    'separator',
    'Delete…'
  ])
  for (const item of items) (item.click as (() => void) | undefined)?.()
  expect(act.openOriginal).toHaveBeenCalledOnce()
  expect(act.edit).toHaveBeenCalledOnce()
  expect(act.remove).toHaveBeenCalledOnce()
})

test('a screenshot without a link has no open original', () => {
  const items = saveMenuTemplate({ hasLink: false }, actions())
  expect(items.map((item) => item.label ?? item.type)).toEqual(['Edit…', 'separator', 'Delete…'])
})
