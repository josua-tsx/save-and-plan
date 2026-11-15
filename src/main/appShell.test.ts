import { describe, expect, it } from 'vitest'
import type { SettingsStore } from './db/settings'
import { shouldOfferLogin, trayTemplate } from './appShell'

const act = {
  open: () => {},
  saveLink: () => {},
  exportLibrary: () => {},
  openToday: () => {},
  toggleLogin: () => {},
  quit: () => {}
}

const labels = (left: number | null): (string | undefined)[] =>
  trayTemplate({ left, openAtLogin: false, canSetLogin: true }, act).map((item) =>
    item.type === 'separator' ? '-' : item.label
  )

describe('menu bar menu', () => {
  it("the menu lists today's count", () => {
    expect(labels(2)).toEqual([
      'Open Save and Plan',
      'Save a link…',
      'Export library…',
      '-',
      'Today: 2 left',
      '-',
      'Open at login',
      '-',
      'Quit Save and Plan'
    ])
    expect(labels(0)).toContain('Today: done for today')
    expect(labels(null)).toEqual([
      'Open Save and Plan',
      'Save a link…',
      'Export library…',
      '-',
      'Open at login',
      '-',
      'Quit Save and Plan'
    ])
  })

  it('open at login is a checkmark that greys out in dev', () => {
    const item = (openAtLogin: boolean, canSetLogin: boolean): unknown =>
      trayTemplate({ left: null, openAtLogin, canSetLogin }, act).find(
        (i) => i.label === 'Open at login'
      )
    expect(item(true, true)).toMatchObject({ type: 'checkbox', checked: true, enabled: true })
    expect(item(false, false)).toMatchObject({ type: 'checkbox', checked: false, enabled: false })
  })

  it('each item runs its action', () => {
    const ran: string[] = []
    const record = Object.fromEntries(
      Object.keys(act).map((key) => [key, () => void ran.push(key)])
    ) as typeof act
    for (const item of trayTemplate({ left: 1, openAtLogin: false, canSetLogin: true }, record)) {
      item.click?.({} as never, undefined, {} as never)
    }
    expect(ran).toEqual(['open', 'saveLink', 'exportLibrary', 'openToday', 'toggleLogin', 'quit'])
  })
})

it('login is offered once on the installed app', () => {
  const values = new Map<string, string>()
  const settings: SettingsStore = {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => void values.set(key, value)
  }
  expect(shouldOfferLogin(settings, false)).toBe(false)
  expect(shouldOfferLogin(settings, true)).toBe(true)
  expect(shouldOfferLogin(settings, true)).toBe(false)
})
