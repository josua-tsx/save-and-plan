import { describe, expect, it } from 'vitest'
import type { ArrangeError } from '@shared/types'
import { arrangeMessage, arrangingLabel } from './arrange'

describe('arrangeMessage', () => {
  it('every error has its message', () => {
    const errors: ArrangeError[] = [
      'no_key',
      'key_rejected',
      'busy',
      'offline',
      'invalid',
      'nothing',
      'too_many'
    ]
    for (const error of errors) expect(arrangeMessage(error)).toMatch(/\.$/)
    expect(arrangeMessage('busy')).toBe("Gemini's free limit is used up for now. Try again later.")
    expect(arrangeMessage('nothing')).toBe(
      'Nothing to arrange. A plan needs 2 unfinished items and 2 days left.'
    )
  })

  it('stopped has no message', () => {
    expect(arrangeMessage('stopped')).toBeNull()
  })
})

describe('arrangingLabel', () => {
  it('arrangingLabel names the first and last day', () => {
    expect(arrangingLabel(['2026-11-15', '2026-11-16', '2026-11-18'])).toBe(
      'Arranging Sunday to Wednesday'
    )
  })

  it('arrangingLabel with one day', () => {
    expect(arrangingLabel(['2026-11-15'])).toBe('Arranging Sunday')
  })
})
