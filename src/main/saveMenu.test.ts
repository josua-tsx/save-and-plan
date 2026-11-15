import type { MenuItemConstructorOptions } from 'electron'
import { expect, test, vi } from 'vitest'
import {
  bulkMenuTemplate,
  folderPickTemplate,
  folderRowTemplate,
  saveMenuTemplate
} from './saveMenu'

const actions = (): Parameters<typeof saveMenuTemplate>[1] => ({
  openOriginal: vi.fn(),
  edit: vi.fn(),
  remove: vi.fn(),
  toggleFolder: vi.fn(),
  newFolder: vi.fn()
})

const labels = (items: MenuItemConstructorOptions[]): (string | undefined)[] =>
  items.map((item) => item.label ?? item.type)
const click = (item: MenuItemConstructorOptions): void =>
  (item.click as (() => void) | undefined)?.()

test('a link save offers open, edit, folders, and delete', () => {
  const act = actions()
  const items = saveMenuTemplate({ hasLink: true, folders: [] }, act)
  expect(labels(items)).toEqual([
    'Open original',
    'separator',
    'Edit…',
    'Add to folder',
    'separator',
    'Delete…'
  ])
  for (const item of items) click(item)
  expect(act.openOriginal).toHaveBeenCalledOnce()
  expect(act.edit).toHaveBeenCalledOnce()
  expect(act.remove).toHaveBeenCalledOnce()
})

test('a screenshot without a link has no open original', () => {
  const items = saveMenuTemplate({ hasLink: false, folders: [] }, actions())
  expect(labels(items)).toEqual(['Edit…', 'Add to folder', 'separator', 'Delete…'])
})

test('add to folder ticks the folders holding the save', () => {
  const act = actions()
  const items = saveMenuTemplate(
    {
      hasLink: false,
      folders: [
        { id: 'r', name: 'Recipes', checked: true },
        { id: 't', name: 'Tutorials', checked: false }
      ]
    },
    act
  )
  const submenu = items.find((item) => item.label === 'Add to folder')!
    .submenu as MenuItemConstructorOptions[]
  expect(labels(submenu)).toEqual(['Recipes', 'Tutorials', 'separator', 'New folder…'])
  expect(submenu.map((item) => item.checked)).toEqual([true, false, undefined, undefined])
  expect(submenu[0].type).toBe('checkbox')
  click(submenu[1])
  expect(act.toggleFolder).toHaveBeenCalledWith('t')
  click(submenu[3])
  expect(act.newFolder).toHaveBeenCalledOnce()
})

test('the pick menu lists folders then new folder', () => {
  const pick = vi.fn()
  const newFolder = vi.fn()
  const items = folderPickTemplate([{ id: 'r', name: 'Recipes' }], { pick, newFolder })
  expect(labels(items)).toEqual(['Recipes', 'separator', 'New folder…'])
  click(items[0])
  expect(pick).toHaveBeenCalledWith('r')
  expect(labels(folderPickTemplate([], { pick, newFolder }))).toEqual(['New folder…'])
})

test('the folder row menu renames and deletes', () => {
  const rename = vi.fn()
  const remove = vi.fn()
  const items = folderRowTemplate({ rename, remove })
  expect(labels(items)).toEqual(['Rename…', 'Delete…'])
  items.forEach(click)
  expect(rename).toHaveBeenCalledOnce()
  expect(remove).toHaveBeenCalledOnce()
})

test('the bulk menu files and deletes the whole selection', () => {
  const act = { pick: vi.fn(), newFolder: vi.fn(), remove: vi.fn() }
  const items = bulkMenuTemplate(3, [{ id: 'r', name: 'Recipes' }], act)
  expect(labels(items)).toEqual(['Add to folder', 'separator', 'Delete 3 saves…'])
  const submenu = items[0].submenu as MenuItemConstructorOptions[]
  expect(labels(submenu)).toEqual(['Recipes', 'separator', 'New folder…'])
  click(submenu[0])
  expect(act.pick).toHaveBeenCalledWith('r')
  click(items[2])
  expect(act.remove).toHaveBeenCalledOnce()
})
