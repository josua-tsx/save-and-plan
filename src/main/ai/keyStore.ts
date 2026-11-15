import type { GeminiKeyState } from '@shared/types'
import type { SettingsStore } from '../db/settings'

/** Wired to Electron's `safeStorage`, which keeps its key in the macOS Keychain. */
export interface Encryption {
  available(): boolean
  encrypt(text: string): Buffer
  decrypt(bytes: Buffer): string
}

export interface KeyStore {
  /** The plain key, for main-process requests only. It never goes to the renderer. */
  get(): string | null
  set(key: string): void
  clear(): void
  markRejected(): void
  state(): GeminiKeyState
}

const KEY = 'gemini.key'
const REJECTED = 'gemini.keyRejected'

export function createKeyStore(deps: {
  settings: SettingsStore
  encryption: Encryption
}): KeyStore {
  const { settings, encryption } = deps

  function get(): string | null {
    const stored = settings.get(KEY)
    if (!stored) return null
    try {
      return encryption.decrypt(Buffer.from(stored, 'base64')) || null
    } catch {
      return null
    }
  }

  return {
    get,
    set(key) {
      const trimmed = key.trim()
      if (!trimmed) throw new Error('Key is empty')
      if (!encryption.available()) throw new Error('Keychain encryption unavailable')
      settings.set(KEY, encryption.encrypt(trimmed).toString('base64'))
      settings.set(REJECTED, '')
    },
    clear() {
      settings.set(KEY, '')
      settings.set(REJECTED, '')
    },
    markRejected() {
      settings.set(REJECTED, '1')
    },
    state: () => ({ set: get() !== null, rejected: settings.get(REJECTED) === '1' })
  }
}
