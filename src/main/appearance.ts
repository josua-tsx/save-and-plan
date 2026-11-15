import type { Appearance } from '@shared/types'
import type { SettingsStore } from './db/settings'

const KEY = 'appearance'

export function isAppearance(value: unknown): value is Appearance {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function readAppearance(settings: SettingsStore): Appearance {
  const value = settings.get(KEY)
  return isAppearance(value) ? value : 'system'
}

export function writeAppearance(settings: SettingsStore, value: Appearance): void {
  settings.set(KEY, value)
}
