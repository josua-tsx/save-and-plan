import { app, clipboard, globalShortcut } from 'electron'
import { join } from 'path'
import { optimizer } from '@electron-toolkit/utils'
import { CHANNELS } from '@shared/api'
import readTextHelper from '../../resources/bin/read-text?asset&asarUnpack'
import { createAppleModel } from './ai/appleModel'
import { createUnderstandStep } from './ai/understand'
import { openDatabase } from './db/database'
import { createPlansRepo } from './db/plans'
import { createSavesRepo } from './db/saves'
import { createSettingsStore } from './db/settings'
import { createHighlightSlot } from './highlight'
import { renderPage } from './extract/render'
import { createExtractStep } from './extract/step'
import { registerIpc } from './ipc'
import { createKeywordSearch } from './search/keyword'
import { createJobQueue } from './jobs/queue'
import { extractUrl } from './links/extractUrl'
import { handleMediaProtocol, registerMediaScheme } from './media/protocol'
import { createShortcutManager } from './shortcut'
import { createReadTextStep, createTextReader } from './vision/readText'
import { createMainWindow, type MainWindow } from './windows/mainWindow'
import { createSaveWindow } from './windows/saveWindow'

// Development runs keep their own library, apart from the installed app's.
app.setPath(
  'userData',
  join(app.getPath('appData'), app.isPackaged ? 'Save and Plan' : 'save-and-plan-dev')
)

registerMediaScheme()

let mainWindow: MainWindow | null = null

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => mainWindow?.show())

  app.whenReady().then(() => {
    app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

    const mediaRoot = app.getPath('userData')
    handleMediaProtocol(mediaRoot)
    const db = openDatabase(join(mediaRoot, 'library.db'))
    const saves = createSavesRepo(db)
    const settings = createSettingsStore(db)
    const saveWindow = createSaveWindow()
    const main = createMainWindow()
    mainWindow = main

    const logTiming = process.env['SAP_TIMING'] === '1'
    let pressedAt: number | null = null

    // Development only: pretend another app already holds this accelerator.
    const simulatedTaken = app.isPackaged ? undefined : process.env['SAP_SIMULATE_SHORTCUT_TAKEN']

    const shortcuts = createShortcutManager(
      {
        register: (accelerator, onPress) =>
          accelerator !== simulatedTaken && globalShortcut.register(accelerator, onPress),
        unregister: (accelerator) => globalShortcut.unregister(accelerator)
      },
      settings,
      () => {
        pressedAt = performance.now()
        void Promise.resolve(clipboard.readText()).then((text) => saveWindow.open(extractUrl(text)))
      }
    )

    const model = createAppleModel({ socketPath: join(mediaRoot, 'fm.sock') })
    const queue = createJobQueue({
      db,
      saves,
      steps: {
        extract: createExtractStep({
          fetch: globalThis.fetch,
          saves,
          mediaRoot,
          render: renderPage
        }),
        read_text: createReadTextStep({
          readText: createTextReader(readTextHelper),
          saves,
          mediaRoot
        }),
        understand: createUnderstandStep({ chat: model.chat, saves })
      },
      onSaveChanged: () => main.send(CHANNELS.savesChanged, undefined)
    })

    const keyword = createKeywordSearch(db)
    registerIpc({
      saves,
      plans: createPlansRepo(db, saves),
      search: (query) => keyword.search(query),
      mediaRoot,
      queue,
      shortcuts,
      saveWindow,
      mainWindow: main,
      highlight: createHighlightSlot(),
      onSaveWindowShown: () => {
        if (logTiming && pressedAt !== null) {
          console.log(`save window shown in ${Math.round(performance.now() - pressedAt)} ms`)
        }
        pressedAt = null
      }
    })
    queue.start()
    shortcuts.start()

    app.on('activate', () => main.show())
    app.on('will-quit', () => {
      globalShortcut.unregisterAll()
      queue.stop()
      model.stop()
      db.close()
    })
  })

  // The app stays running with no windows so the shortcut keeps working.
  app.on('window-all-closed', () => {})
}
