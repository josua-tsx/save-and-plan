type KeyCombo = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

const SYMBOLS: Record<string, string> = { Control: '⌃', Alt: '⌥', Shift: '⇧', Command: '⌘' }

/** Reads `code`, not `key`, because Option changes the typed character on a Mac. */
function keyName(code: string): string | null {
  const match = /^(?:Key([A-Z])|Digit([0-9])|(F(?:[1-9]|1[0-2])))$/.exec(code)
  return match ? (match[1] ?? match[2] ?? match[3]) : null
}

// With Command alone (or Command+Shift) these are standard commands every app relies on.
const RESERVED_WITH_COMMAND = new Set(['Q', 'W', 'C', 'V', 'X', 'A', 'Z'])

/**
 * Returns null for anything unsafe to register system-wide: no key, Shift as the only
 * modifier (it would swallow a capital letter), or a standard Command shortcut.
 */
export function acceleratorFromKeyEvent(e: KeyCombo): string | null {
  const key = keyName(e.code)
  if (!key || !(e.ctrlKey || e.altKey || e.metaKey)) return null
  if (e.metaKey && !e.ctrlKey && !e.altKey && RESERVED_WITH_COMMAND.has(key)) return null
  const modifiers = [
    e.ctrlKey && 'Control',
    e.altKey && 'Alt',
    e.shiftKey && 'Shift',
    e.metaKey && 'Command'
  ].filter((m): m is string => Boolean(m))
  return [...modifiers, key].join('+')
}

export function formatAccelerator(accelerator: string): string {
  return accelerator
    .split('+')
    .map((part) => SYMBOLS[part] ?? part)
    .join('')
}
