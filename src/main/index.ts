import {
  app,
  type BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  powerMonitor,
  safeStorage,
  shell,
  Tray
} from 'electron'
import { join } from 'path'
import { optimizer } from '@electron-toolkit/utils'
import { CHANNELS } from '@shared/api'
import { localDay } from '@shared/days'
import { localTime } from '@shared/times'
import readTextHelper from '../../resources/bin/read-text?asset&asarUnpack'
import trayIconPath from '../../resources/trayTemplate.png?asset&asarUnpack'
import { createAppleModel } from './ai/appleModel'
import { createArranger } from './ai/arrange'
import { createDescribeStep } from './ai/describe'
import { createEmbedStep } from './ai/embed'
import { createKeyStore } from './ai/keyStore'
import { shouldOfferLogin, trayTemplate } from './appShell'
import { createUnderstandStep } from './ai/understand'
import { openDatabase } from './db/database'
import { createFoldersRepo } from './db/folders'
import { createPlansRepo } from './db/plans'
import { createSavesRepo } from './db/saves'
import { createSettingsStore } from './db/settings'
import { createHighlightSlot } from './highlight'
import { renderPage } from './extract/render'
import { createExtractStep } from './extract/step'
import { registerIpc } from './ipc'
import { createNavigation } from './navigation'
import { createReminderScheduler, dueReminders, reminderText } from './reminders'
import { exportLibrary } from './library/export'
import { importLibrary } from './library/import'
import { readAppearance } from './appearance'
import type { ImportSummary } from '@shared/types'
import { createKeywordSearch } from './search/keyword'
import { createSearch } from './search/semantic'
import { createJobQueue } from './jobs/queue'
import { extractUrl } from './links/extractUrl'
import { handleMediaProtocol, registerMediaScheme } from './media/protocol'
import { createShortcutManager } from './shortcut'
import { createReadTextStep, createTextReader } from './vision/readText'
import { createMainWindow, type MainWindow } from './windows/mainWindow'
import { createSaveWindow } from './windows/saveWindow'
import { createSettingsWindow } from './windows/settingsWindow'

// Development runs keep their own library, apart from the installed app's.
app.setPath(
  'userData',
  join(app.getPath('appData'), app.isPackaged ? 'Save and Plan' : 'save-and-plan-dev')
)

registerMediaScheme()

// Gemini reads a 1,024 px image as well as the full one, at a fraction of the upload.
const LONG_SIDE = 1024

let mainWindow: MainWindow | null = null
// Module level so the menu bar icon is not collected.
let tray: Tray | null = null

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
    nativeTheme.themeSource = readAppearance(settings)
    const saveWindow = createSaveWindow()
    const settingsWindow = createSettingsWindow()
    const keys = createKeyStore({
      settings,
      encryption: {
        available: () => safeStorage.isEncryptionAvailable(),
        encrypt: (text) => safeStorage.encryptString(text),
        decrypt: (bytes) => safeStorage.decryptString(bytes)
      }
    })
    // Started at login, the app waits in the menu bar.
    const showOnStart = !app.getLoginItemSettings().wasOpenedAtLogin
    const main = createMainWindow({ showOnStart })
    mainWindow = main
    let quitting = false
    app.on('before-quit', () => {
      quitting = true
    })
    main.onClosed(() => {
      if (!quitting) app.dock?.hide()
    })
    main.onShown(() => void app.dock?.show())
    if (!showOnStart) app.dock?.hide()
    if (shouldOfferLogin(settings, app.isPackaged)) app.setLoginItemSettings({ openAtLogin: true })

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
        describe: createDescribeStep({
          keys,
          prepare(path) {
            const image = nativeImage.createFromPath(path)
            if (image.isEmpty()) return null
            const { width, height } = image.getSize()
            const scale = Math.min(1, LONG_SIDE / Math.max(width, height))
            const sized =
              scale < 1
                ? image.resize({
                    width: Math.max(1, Math.round(width * scale)),
                    height: Math.max(1, Math.round(height * scale))
                  })
                : image
            return { bytes: sized.toJPEG(80), mimeType: 'image/jpeg' }
          },
          fetch: globalThis.fetch,
          saves,
          mediaRoot
        }),
        understand: createUnderstandStep({ chat: model.chat, saves }),
        embed: createEmbedStep({ keys, fetch: globalThis.fetch, saves })
      },
      onSaveChanged: () => main.send(CHANNELS.savesChanged, undefined)
    })

    const plans = createPlansRepo(db, saves)
    const navigation = createNavigation()

    function openToday(): void {
      navigation.request('today')
      main.show()
      main.send(CHANNELS.appNavigate, 'today')
    }

    async function pickFolder(
      window: BrowserWindow | null,
      options: Electron.OpenDialogOptions
    ): Promise<string | null> {
      const picked = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options)
      return picked.canceled ? null : (picked.filePaths[0] ?? null)
    }

    // One at a time, since both write to the library or its folder.
    let busy = false
    async function exportTo(window: BrowserWindow | null): Promise<boolean> {
      if (busy) return false
      busy = true
      try {
        // The app is often running from the menu bar alone, behind other apps.
        if (!window) app.focus({ steal: true })
        const destination = await pickFolder(window, {
          title: 'Export library',
          buttonLabel: 'Export',
          properties: ['openDirectory', 'createDirectory']
        })
        if (!destination) return false
        const folder = await exportLibrary({ db, mediaRoot, destination, now: new Date() })
        shell.showItemInFolder(folder)
        return true
      } catch (error) {
        const options = {
          type: 'warning' as const,
          message: "Couldn't export the library.",
          detail: error instanceof Error ? error.message : String(error)
        }
        if (window) await dialog.showMessageBox(window, options)
        else await dialog.showMessageBox(options)
        return false
      } finally {
        busy = false
      }
    }

    async function importFrom(window: BrowserWindow | null): Promise<ImportSummary | null> {
      if (busy) return null
      busy = true
      try {
        const source = await pickFolder(window, {
          title: 'Import library',
          buttonLabel: 'Import',
          properties: ['openDirectory']
        })
        if (!source) return null
        const result = await importLibrary({ db, mediaRoot, source })
        if (!result.ok) return result
        for (const id of result.processing) queue.enqueue(id)
        main.send(CHANNELS.savesChanged, undefined)
        return { ok: true, added: result.added, skipped: result.skipped }
      } catch (error) {
        console.error('import failed', error)
        return { ok: false, error: 'failed' }
      } finally {
        busy = false
      }
    }

    const trayIcon = nativeImage.createFromPath(trayIconPath)
    trayIcon.setTemplateImage(true)
    tray = new Tray(trayIcon)
    tray.setToolTip('Save and Plan')
    // Built on each click so the Today count is current.
    const popUpTrayMenu = (): void => {
      const today = plans.today(localDay(new Date()))
      const menu = Menu.buildFromTemplate(
        trayTemplate(
          {
            left: today.plans.length
              ? today.plans.reduce((n, b) => n + b.items.filter((i) => !i.done).length, 0)
              : null,
            openAtLogin: app.getLoginItemSettings().openAtLogin,
            canSetLogin: app.isPackaged
          },
          {
            open: () => main.show(),
            saveLink: () => saveWindow.open(null),
            exportLibrary: () => void exportTo(null),
            openToday,
            toggleLogin: () =>
              app.setLoginItemSettings({ openAtLogin: !app.getLoginItemSettings().openAtLogin }),
            quit: () => app.quit()
          }
        )
      )
      tray?.popUpContextMenu(menu)
    }
    tray.on('click', popUpTrayMenu)
    tray.on('right-click', popUpTrayMenu)
    // Held so a shown notification is not collected before its click arrives.
    const shown = new Set<Notification>()

    const reminders = createReminderScheduler({
      check() {
        const now = new Date()
        const today = plans.today(localDay(now))
        for (const block of dueReminders(plans.reminderRows(), today, localTime(now))) {
          // Marked first, so a notification that throws is not retried every minute.
          plans.markReminded(block.plan.id, today.day)
          try {
            const notification = new Notification(reminderText(block))
            shown.add(notification)
            notification.on('click', () => {
              shown.delete(notification)
              openToday()
            })
            notification.on('close', () => shown.delete(notification))
            notification.show()
          } catch (error) {
            console.error('reminder failed', error)
          }
        }
      },
      every(ms, fn) {
        const timer = setInterval(fn, ms)
        return () => clearInterval(timer)
      },
      onResume(fn) {
        powerMonitor.on('resume', fn)
        return () => powerMonitor.off('resume', fn)
      }
    })

    const search = createSearch({
      keyword: createKeywordSearch(db),
      saves,
      keys,
      fetch: globalThis.fetch,
      onTiming: logTiming ? (ms) => console.log(`search ranked in ${Math.round(ms)} ms`) : undefined
    })
    registerIpc({
      saves,
      plans,
      folders: createFoldersRepo(db),
      arranger: createArranger({
        keys,
        fetch: globalThis.fetch,
        plans,
        today: () => localDay(new Date())
      }),
      search: (query) => search.search(query),
      mediaRoot,
      queue,
      shortcuts,
      saveWindow,
      mainWindow: main,
      highlight: createHighlightSlot(),
      navigation,
      keys,
      settingsWindow,
      settings,
      library: { exportTo, importFrom },
      onSaveWindowShown: () => {
        if (logTiming && pressedAt !== null) {
          console.log(`save window shown in ${Math.round(performance.now() - pressedAt)} ms`)
        }
        pressedAt = null
      }
    })
    queue.start()
    // Embeddings that ran out of retries, for example on Gemini's rate limit, get another try.
    if (keys.get()) for (const id of saves.withoutEmbedding()) queue.enqueueFrom(id, 'embed')
    shortcuts.start()
    reminders.start()

    app.on('activate', () => main.show())
    app.on('will-quit', () => {
      globalShortcut.unregisterAll()
      reminders.stop()
      queue.stop()
      model.stop()
      db.close()
    })
  })

  // The app stays running with no windows so the shortcut keeps working.
  app.on('window-all-closed', () => {})
}
