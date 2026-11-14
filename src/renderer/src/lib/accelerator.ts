type KeyCombo = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

const SYMBOLS: Record<string, string> = { Control: '⌃', Alt: '⌥', Shift: '⇧', Command: '⌘' }

/** Reads `code`, not `key`, because Option changes the typed character on a Mac. */
function keyName(code: string): string | null {
  const match = /^(?:Key([A-Z])|Digit([0-9])|(F(?:[1-9]|1[0-2])))$/.exec(code)
  return match ? (match[1] ?? match[2] ?? match[3]) : null
}

export function acceleratorFromKeyEvent(e: KeyCombo): string | null {
  const key = keyName(e.code)
  const modifiers = [
    e.ctrlKey && 'Control',
    e.altKey && 'Alt',
    e.shiftKey && 'Shift',
    e.metaKey && 'Command'
  ].filter((m): m is string => Boolean(m))
  if (!key || modifiers.length === 0) return null
  return [...modifiers, key].join('+')
}

export function formatAccelerator(accelerator: string): string {
  return accelerator
    .split('+')
    .map((part) => SYMBOLS[part] ?? part)
    .join('')
}
