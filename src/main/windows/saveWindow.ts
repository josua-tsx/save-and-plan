import { BrowserWindow, screen } from 'electron'
import { CHANNELS } from '@shared/api'
import { detectPlatform } from '../links/platform'
import { loadRenderer, preloadPath } from './loadRenderer'

export interface SaveWindow {
  open(url: string | null, image?: Uint8Array): void
  hide(): void
  isVisible(): boolean
}

const WIDTH = 560
const HEIGHT = 150

/**
 * Created once at startup and only ever hidden, so the shortcut shows it without a page load.
 * `type: 'panel'` lets it take keyboard input without pulling the app in front of the one in use.
 */
export function createSaveWindow(): SaveWindow {
  const window = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    show: false,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    type: 'panel',
    skipTaskbar: true,
    fullscreenable: false,
    transparent: true,
    vibrancy: 'popover',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: preloadPath,
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  const loaded = new Promise<void>((resolve) =>
    window.webContents.once('did-finish-load', () => resolve())
  )
  loadRenderer(window, '/save')
  window.on('blur', () => window.hide())

  return {
    isVisible: () => window.isVisible(),
    hide: () => window.hide(),
    open(url, image) {
      if (window.isVisible()) {
        window.focus()
        return
      }
      void loaded.then(() => {
        window.webContents.send(CHANNELS.saveWindowOpen, {
          url,
          platform: url ? detectPlatform(url) : null,
          image: image ?? null
        })
        const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
        window.setPosition(
          Math.round(workArea.x + (workArea.width - WIDTH) / 2),
          Math.round(workArea.y + workArea.height / 4)
        )
        window.show()
        window.focus()
        window.webContents.focus()
      })
    }
  }
}
