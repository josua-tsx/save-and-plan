import { describe, expect, it } from 'vitest'
import type { SettingsStore } from '../db/settings'
import { createKeyStore, KeyError, type Encryption } from './keyStore'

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
    keys.set('  AIzaSECRETKEY1234567890  ')
    const stored = [...settings.raw.values()].join('|')
    expect(stored).not.toContain('AIzaSECRETKEY1234567890')
    expect(stored).not.toContain('0987654321YEKTERCESazIA')
    expect(keys.get()).toBe('AIzaSECRETKEY1234567890')
    expect(keys.state()).toEqual({ set: true, rejected: false })
  })

  it('set clears the rejected flag', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    keys.set('first-key-1234567890-abc')
    keys.markRejected()
    expect(keys.state()).toEqual({ set: true, rejected: true })
    keys.set('second-key-1234567890-abc')
    expect(keys.state()).toEqual({ set: true, rejected: false })
  })

  it('clear removes the key and the flag', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    keys.set('a-key-1234567890-abcdefgh')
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
    expect(() => keys.set('a-key-1234567890-abcdefgh')).toThrow('Keychain encryption unavailable')
    expect(settings.raw.size).toBe(0)
  })

  it('an empty or malformed key is refused', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    for (const bad of [
      '   ',
      'short',
      'AIza1234567890\n1234567890',
      'AIza 1234567890 1234567890',
      'AIzaé1234567890123456789'
    ]) {
      expect(() => keys.set(bad)).toThrow(KeyError)
    }
    expect(keys.state().set).toBe(false)
  })

  it('errors say why', () => {
    const keys = createKeyStore({ settings: memorySettings(), encryption: reversing })
    expect(() => keys.set('short')).toThrow(expect.objectContaining({ reason: 'invalid' }))
    const locked = createKeyStore({
      settings: memorySettings(),
      encryption: { ...reversing, available: () => false }
    })
    expect(() => locked.set('AIza12345678901234567890')).toThrow(
      expect.objectContaining({ reason: 'unavailable' })
    )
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
    keys.set('a-key-1234567890-abcdefgh')
    expect(keys.get()).toBeNull()
  })
})
