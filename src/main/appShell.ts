import type { MenuItemConstructorOptions } from 'electron'
import type { SettingsStore } from './db/settings'

export interface TrayState {
  /** Unchecked items today across plans. Null when nothing is planned today. */
  left: number | null
  openAtLogin: boolean
  /** False in development, where the login item would point at the dev Electron binary. */
  canSetLogin: boolean
}

export interface TrayActions {
  open(): void
  saveLink(): void
  exportLibrary(): void
  openToday(): void
  toggleLogin(): void
  quit(): void
}

export function trayTemplate(state: TrayState, act: TrayActions): MenuItemConstructorOptions[] {
  const today: MenuItemConstructorOptions[] =
    state.left === null
      ? []
      : [
          {
            label: state.left === 0 ? 'Today: done for today' : `Today: ${state.left} left`,
            click: act.openToday
          },
          { type: 'separator' }
        ]
  return [
    { label: 'Open Save and Plan', click: act.open },
    { label: 'Save a link…', click: act.saveLink },
    { label: 'Export library…', click: act.exportLibrary },
    { type: 'separator' },
    ...today,
    {
      label: 'Open at login',
      type: 'checkbox',
      checked: state.openAtLogin,
      enabled: state.canSetLogin,
      click: act.toggleLogin
    },
    { type: 'separator' },
    { label: 'Quit Save and Plan', click: act.quit }
  ]
}

const LOGIN_OFFERED = 'loginOffered'

/** True once, on the installed app's first run. Turning login off later is never undone. */
export function shouldOfferLogin(settings: SettingsStore, packaged: boolean): boolean {
  if (!packaged || settings.get(LOGIN_OFFERED) !== null) return false
  settings.set(LOGIN_OFFERED, '1')
  return true
}
