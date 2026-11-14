import { expect, test } from 'vitest'
import { createHighlightSlot } from './highlight'

test('hands a pending highlight over once', () => {
  const slot = createHighlightSlot()
  expect(slot.take()).toBeNull()
  slot.set('a')
  slot.set('b')
  expect(slot.take()).toBe('b')
  expect(slot.take()).toBeNull()
})
