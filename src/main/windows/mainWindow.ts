import { BrowserWindow } from 'electron'
import { loadRenderer, preloadPath } from './loadRenderer'

export interface MainWindow {
  show(): void
  send(channel: string, payload: unknown): void
  isVisible(): boolean
  onClosed(fn: () => void): void
  onShown(fn: () => void): void
}

/** Closing the main window destroys it; `show` builds it again. The app keeps running without it. */
export function createMainWindow({ showOnStart }: { showOnStart: boolean }): MainWindow {
  let window: BrowserWindow | null = null
  const closed: (() => void)[] = []
  const shown: (() => void)[] = []

  function build(): BrowserWindow {
    const created = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 1180,
      minHeight: 720,
      show: false,
      title: 'Save and Plan',
      titleBarStyle: 'hiddenInset',
      // Centers the traffic lights in the sidebar's 52 px top band.
      trafficLightPosition: { x: 20, y: 20 },
      webPreferences: {
        preload: preloadPath,
        sandbox: false,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    created.once('ready-to-show', () => created.show())
    created.on('show', () => shown.forEach((fn) => fn()))
    created.on('closed', () => {
      window = null
      closed.forEach((fn) => fn())
    })
    // The library never navigates away or opens child windows.
    created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    created.webContents.on('will-navigate', (event) => event.preventDefault())
    loadRenderer(created, '/')
    return created
  }

  if (showOnStart) window = build()

  return {
    onClosed: (fn) => void closed.push(fn),
    onShown: (fn) => void shown.push(fn),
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
