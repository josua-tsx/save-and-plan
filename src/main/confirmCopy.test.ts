import { expect, test } from 'vitest'
import { deleteFolderCopy, deletePlanCopy, deleteSaveCopy, deleteSavesCopy } from './confirmCopy'

test('a save in no plan', () => {
  expect(deleteSaveCopy('Pasta night', [])).toEqual({
    message: 'Delete "Pasta night"?',
    detail: 'Its images will be deleted too.'
  })
})

test('a save in plans lists them', () => {
  expect(deleteSaveCopy('Pasta', ['Week']).detail).toBe(
    'It will be removed from Week. Its images will be deleted too.'
  )
  expect(deleteSaveCopy('Pasta', ['Week', 'Dinners']).detail).toBe(
    'It will be removed from Week and Dinners. Its images will be deleted too.'
  )
  expect(deleteSaveCopy('Pasta', ['A', 'B', 'C']).detail).toBe(
    'It will be removed from A, B, and C. Its images will be deleted too.'
  )
})

test('a long name is cut short', () => {
  const { message } = deleteSaveCopy('x'.repeat(100), [])
  expect(message).toBe(`Delete "${'x'.repeat(59)}…"?`)
})

test('a folder', () => {
  expect(deleteFolderCopy('Recipes', 3)).toEqual({
    message: 'Delete "Recipes"?',
    detail: 'Its 3 saves stay in your library.'
  })
  expect(deleteFolderCopy('Recipes', 1).detail).toBe('Its 1 save stays in your library.')
})

test('a plan', () => {
  expect(deletePlanCopy('Week', 1)).toEqual({
    message: 'Delete "Week"?',
    detail: 'Its 1 item leaves the plan. The saves stay in your library.'
  })
  expect(deletePlanCopy('Week', 4).detail).toBe(
    'Its 4 items leave the plan. The saves stay in your library.'
  )
})

test('several saves', () => {
  expect(deleteSavesCopy(3, [])).toEqual({
    message: 'Delete 3 saves?',
    detail: 'Their images will be deleted too.'
  })
  expect(deleteSavesCopy(3, ['Week', 'Dinners']).detail).toBe(
    'They will be removed from Week and Dinners. Their images will be deleted too.'
  )
})
