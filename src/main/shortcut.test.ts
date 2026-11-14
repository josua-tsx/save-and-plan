import { beforeEach, expect, test } from 'vitest'
import { openDatabase } from './db/database'
import { createSettingsStore } from './db/settings'
import { createShortcutManager, DEFAULT_SHORTCUT } from './shortcut'

let taken: Set<string>
let active: Map<string, () => void>
let settings: ReturnType<typeof createSettingsStore>
const deps = {
  register: (a: string, cb: () => void): boolean => {
    if (a === 'Bad+Key') throw new Error('invalid accelerator')
    if (taken.has(a)) return false
    active.set(a, cb)
    return true
  },
  unregister: (a: string): void => void active.delete(a)
}
beforeEach(() => {
  taken = new Set()
  active = new Map()
  settings = createSettingsStore(openDatabase(':memory:'))
})

test('registers the default and fires onPress', () => {
  let presses = 0
  const m = createShortcutManager(deps, settings, () => presses++)
  expect(m.start()).toEqual({ accelerator: 'Control+Alt+S', registered: true })
  active.get(DEFAULT_SHORTCUT)!()
  expect(presses).toBe(1)
})

test('reports a taken shortcut', () => {
  taken.add('Control+Alt+S')
  const m = createShortcutManager(deps, settings, () => {})
  expect(m.start()).toEqual({ accelerator: 'Control+Alt+S', registered: false })
})

test('change registers, persists, and releases the old one', () => {
  const m = createShortcutManager(deps, settings, () => {})
  m.start()
  expect(m.change('Control+Alt+D')).toEqual({ accelerator: 'Control+Alt+D', registered: true })
  expect([...active.keys()]).toEqual(['Control+Alt+D'])
  expect(settings.get('shortcut')).toBe('Control+Alt+D')
  expect(createShortcutManager(deps, settings, () => {}).get().accelerator).toBe('Control+Alt+D')
})

test.each(['Control+Alt+X', 'Bad+Key'])('a failed change to %s keeps the old shortcut', (next) => {
  taken.add('Control+Alt+X')
  const m = createShortcutManager(deps, settings, () => {})
  m.start()
  expect(m.change(next)).toEqual({ accelerator: next, registered: false })
  expect(m.get()).toEqual({ accelerator: 'Control+Alt+S', registered: true })
  expect([...active.keys()]).toEqual(['Control+Alt+S'])
  expect(settings.get('shortcut')).toBeNull()
})
