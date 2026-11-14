import { BrowserWindow } from 'electron'
import { loadRenderer, preloadPath } from './loadRenderer'

export interface MainWindow {
  show(): void
  send(channel: string, payload: unknown): void
  isVisible(): boolean
}

/** Closing the main window destroys it; `show` builds it again. The app keeps running without it. */
export function createMainWindow(): MainWindow {
  let window: BrowserWindow | null = null

  function build(): BrowserWindow {
    const created = new BrowserWindow({
      width: 900,
      height: 670,
      minWidth: 480,
      minHeight: 360,
      show: false,
      title: 'Save and Plan',
      webPreferences: {
        preload: preloadPath,
        sandbox: false,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    created.once('ready-to-show', () => created.show())
    created.on('closed', () => {
      window = null
    })
    // The library never navigates away or opens child windows.
    created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    created.webContents.on('will-navigate', (event) => event.preventDefault())
    loadRenderer(created, '/')
    return created
  }

  window = build()

  return {
    isVisible: () => window?.isVisible() ?? false,
    send: (channel, payload) => window?.webContents.send(channel, payload),
    show() {
      if (!window) {
        window = build()
        return
      }
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
    }
  }
}
