import type { ShortcutState } from '@shared/types'
import type { SettingsStore } from './db/settings'

export const DEFAULT_SHORTCUT = 'Control+Alt+S'
const SETTINGS_KEY = 'shortcut'

export interface ShortcutDeps {
  /** Returns false, or throws, when the accelerator cannot be registered. */
  register(accelerator: string, onPress: () => void): boolean
  unregister(accelerator: string): void
}

export interface ShortcutManager {
  start(): ShortcutState
  get(): ShortcutState
  /** Returns the requested accelerator's result. On failure the previous shortcut stays in effect. */
  change(accelerator: string): ShortcutState
}

export function createShortcutManager(
  deps: ShortcutDeps,
  settings: SettingsStore,
  onPress: () => void
): ShortcutManager {
  let state: ShortcutState = {
    accelerator: settings.get(SETTINGS_KEY) ?? DEFAULT_SHORTCUT,
    registered: false
  }

  function tryRegister(accelerator: string): boolean {
    try {
      return deps.register(accelerator, onPress)
    } catch {
      return false
    }
  }

  return {
    get: () => ({ ...state }),
    start() {
      state = { ...state, registered: tryRegister(state.accelerator) }
      return { ...state }
    },
    change(accelerator) {
      const previous = state
      if (previous.registered) deps.unregister(previous.accelerator)
      if (tryRegister(accelerator)) {
        settings.set(SETTINGS_KEY, accelerator)
        state = { accelerator, registered: true }
        return { ...state }
      }
      if (previous.registered) {
        state = { ...previous, registered: tryRegister(previous.accelerator) }
      }
      return { accelerator, registered: false }
    }
  }
}
