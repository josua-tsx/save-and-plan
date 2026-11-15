import { BrowserWindow } from 'electron'
import { loadRenderer, preloadPath } from './loadRenderer'

export interface SettingsWindow {
  show(): void
}

/** Built on first use and again after it closes. Opening it twice focuses the first one. */
export function createSettingsWindow(): SettingsWindow {
  let window: BrowserWindow | null = null
  return {
    show() {
      if (window) {
        if (window.isMinimized()) window.restore()
        window.show()
        window.focus()
        return
      }
      const created = new BrowserWindow({
        width: 620,
        height: 320,
        show: false,
        resizable: false,
        minimizable: false,
        fullscreenable: false,
        title: 'Settings',
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 20, y: 20 },
        webPreferences: {
          preload: preloadPath,
          sandbox: false,
          contextIsolation: true,
          nodeIntegration: false
        }
      })
      window = created
      created.once('ready-to-show', () => created.show())
      created.on('closed', () => {
        window = null
      })
      created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      created.webContents.on('will-navigate', (event) => event.preventDefault())
      loadRenderer(created, '/settings')
    }
  }
}
