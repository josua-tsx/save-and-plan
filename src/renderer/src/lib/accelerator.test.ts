import { expect, test } from 'vitest'
import { acceleratorFromKeyEvent, formatAccelerator } from './accelerator'

type Mods = Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>>
const ev = (
  code: string,
  mods: Mods
): { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean } => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods
})

test('builds accelerators from key events', () => {
  expect(acceleratorFromKeyEvent(ev('KeyS', { ctrlKey: true, altKey: true }))).toBe('Control+Alt+S')
  expect(acceleratorFromKeyEvent(ev('Digit1', { metaKey: true, shiftKey: true }))).toBe(
    'Shift+Command+1'
  )
  expect(acceleratorFromKeyEvent(ev('F5', { altKey: true }))).toBe('Alt+F5')
})
test('needs a modifier and a supported key', () => {
  expect(acceleratorFromKeyEvent(ev('KeyS', {}))).toBeNull()
  expect(acceleratorFromKeyEvent(ev('AltLeft', { altKey: true }))).toBeNull()
  expect(acceleratorFromKeyEvent(ev('Space', { ctrlKey: true }))).toBeNull()
})
test('formats for display', () => {
  expect(formatAccelerator('Control+Alt+S')).toBe('⌃⌥S')
  expect(formatAccelerator('Shift+Command+1')).toBe('⇧⌘1')
})
