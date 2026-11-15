import { expect, test } from 'vitest'
import { cardClick, toggle } from './selection'

test('toggle adds in order and removes', () => {
  expect(toggle([], 'a')).toEqual(['a'])
  expect(toggle(['a'], 'b')).toEqual(['a', 'b'])
  expect(toggle(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
})

test('a plain click opens until something is selected', () => {
  expect(cardClick([], 'a', false)).toEqual({ open: true })
  expect(cardClick(['b'], 'a', false)).toEqual({ selected: ['b', 'a'] })
  expect(cardClick(['a', 'b'], 'a', false)).toEqual({ selected: ['b'] })
})

test('cmd-click selects even with nothing selected', () => {
  expect(cardClick([], 'a', true)).toEqual({ selected: ['a'] })
  expect(cardClick(['a'], 'a', true)).toEqual({ selected: [] })
})
