import { expect, test } from 'vitest'
import { openDatabase } from './database'
import { createSettingsStore } from './settings'

test('gets, sets, and overwrites', () => {
  const s = createSettingsStore(openDatabase(':memory:'))
  expect(s.get('shortcut')).toBeNull()
  s.set('shortcut', 'Control+Alt+S')
  s.set('shortcut', 'Control+Alt+D')
  expect(s.get('shortcut')).toBe('Control+Alt+D')
})
