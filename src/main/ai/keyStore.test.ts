import { describe, expect, it } from 'vitest'
import type { SettingsStore } from '../db/settings'
import { createKeyStore, type Encryption } from './keyStore'

function memorySettings(): SettingsStore & { raw: Map<string, string> } {
  const raw = new Map<string, string>()
  return {
    raw,
    get: (key) => raw.get(key) ?? null,
    set: (key, value) => void raw.set(key, value)
  }
}

const reversing: Encryption = {
  available: () => true,
  encrypt: (text) => Buffer.from([...text].reverse().join('')),
  decrypt: (bytes) => [...bytes.toString()].reverse().join('')
}

describe('Gemini key store', () => {
  it('stores the key encrypted', () => {
    const settings = memorySettings()
    const keys = createKeyStore({ settings, encryption: reversing })
    keys.set('  AIzaSECRETKEY  ')
    const stored = [...settings.raw.values()].join('|')
    expect(stored).not.toContain('AIzaSECRETKEY')
    expect(stored).not.toContain('YEKTERCESazIA')
    expect(keys.get()).toBe('AIzaSECRETKEY')
    expect(keys.state()).toEqual({ set: true, rejected: false })
  })

  it('set clears the rejected flag', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    keys.set('first')
    keys.markRejected()
    expect(keys.state()).toEqual({ set: true, rejected: true })
    keys.set('second')
    expect(keys.state()).toEqual({ set: true, rejected: false })
  })

  it('clear removes the key and the flag', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    keys.set('key')
    keys.markRejected()
    keys.clear()
    expect(keys.get()).toBeNull()
    expect(keys.state()).toEqual({ set: false, rejected: false })
  })

  it('set throws when encryption is unavailable', () => {
    const settings = memorySettings()
    const keys = createKeyStore({
      settings,
      encryption: { ...reversing, available: () => false }
    })
    expect(() => keys.set('key')).toThrow('Keychain encryption unavailable')
    expect(settings.raw.size).toBe(0)
  })

  it('an empty key is refused', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    expect(() => keys.set('   ')).toThrow()
    expect(keys.state().set).toBe(false)
  })

  it('a key that cannot be decrypted reads as not set', () => {
    const settings = memorySettings()
    const keys = createKeyStore({
      settings,
      encryption: {
        ...reversing,
        decrypt: () => {
          throw new Error('bad')
        }
      }
    })
    keys.set('key')
    expect(keys.get()).toBeNull()
  })
})
