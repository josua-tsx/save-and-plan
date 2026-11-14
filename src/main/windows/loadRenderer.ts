import { join } from 'path'
import type { BrowserWindow } from 'electron'

/** Loads the renderer bundle at the given hash route, from the dev server or the built files. */
export function loadRenderer(window: BrowserWindow, hash: string): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    window.loadURL(`${devUrl}#${hash}`)
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  }
}

export const preloadPath = join(__dirname, '../preload/index.js')
