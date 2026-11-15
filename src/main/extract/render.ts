import { BrowserWindow, session } from 'electron'
import type { PageRenderer } from './types'

const PARTITION = 'sap-render'
const WIDTH = 1280
const HEIGHT = 800
const TIMEOUT_MS = 15_000
// Bot checks load a challenge page that reloads itself, so wait until the page stays put.
const SETTLE_MS = 1_500
const MAX_HTML_CHARS = 3 * 1024 * 1024

let sessionReady = false

/** One in-memory session for every render, with no downloads, permissions, or file access. */
function renderSession(): Electron.Session {
  const ses = session.fromPartition(PARTITION)
  if (!sessionReady) {
    ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    ses.setPermissionCheckHandler(() => false)
    ses.on('will-download', (event) => event.preventDefault())
    sessionReady = true
  }
  return ses
}

/** Loads the page in a hidden, sandboxed window, then reads its HTML and captures its top. */
export const renderPage: PageRenderer = async (url) => {
  const window = new BrowserWindow({
    show: false,
    width: WIDTH,
    height: HEIGHT,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      session: renderSession(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  })
  const contents = window.webContents
  contents.setAudioMuted(true)
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', (event, target) => {
    if (!/^https?:/i.test(target)) event.preventDefault()
  })

  try {
    const settled = new Promise<void>((resolve) => {
      let timer: NodeJS.Timeout | undefined
      contents.on('did-start-navigation', (_event, _url, _inPlace, isMainFrame) => {
        if (isMainFrame) clearTimeout(timer)
      })
      contents.on('did-finish-load', () => {
        clearTimeout(timer)
        timer = setTimeout(resolve, SETTLE_MS)
      })
    })
    const timedOut = new Promise<'timeout'>((resolve) =>
      setTimeout(() => resolve('timeout'), TIMEOUT_MS)
    )
    contents.loadURL(url).catch(() => {})
    if ((await Promise.race([settled, timedOut])) === 'timeout') return null

    const html: string = await contents.executeJavaScript(
      `document.documentElement.outerHTML.slice(0, ${MAX_HTML_CHARS})`
    )
    let screenshot: Uint8Array | null = null
    try {
      const image = await contents.capturePage({ x: 0, y: 0, width: WIDTH, height: HEIGHT })
      if (!image.isEmpty()) screenshot = new Uint8Array(image.resize({ width: 640 }).toJPEG(80))
    } catch {
      screenshot = null
    }
    return { html, finalUrl: contents.getURL() || url, screenshot }
  } catch {
    return null
  } finally {
    window.destroy()
  }
}
