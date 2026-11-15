import { expect, test } from 'vitest'
import { openDatabase } from './db/database'
import { createSettingsStore } from './db/settings'
import { isAppearance, readAppearance, writeAppearance } from './appearance'

test('reads back what was stored, and System when unset or unknown', () => {
  const settings = createSettingsStore(openDatabase(':memory:'))
  expect(readAppearance(settings)).toBe('system')
  writeAppearance(settings, 'light')
  expect(readAppearance(settings)).toBe('light')
  settings.set('appearance', 'sepia')
  expect(readAppearance(settings)).toBe('system')
})

test('only the three choices are appearances', () => {
  expect(['system', 'light', 'dark'].every(isAppearance)).toBe(true)
  expect(isAppearance('Dark')).toBe(false)
  expect(isAppearance(undefined)).toBe(false)
})
