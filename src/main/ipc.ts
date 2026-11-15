import { BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron'
import { CHANNELS } from '@shared/api'
import { localDay } from '@shared/days'
import { saveName } from '@shared/names'
import { localTime } from '@shared/times'
import type {
  Appearance,
  ArrangeResult,
  CreatePlanInput,
  CreatePlanResult,
  CreateSaveResult,
  Folder,
  FolderNameResult,
  GeminiKeyState,
  ImportSummary,
  SetGeminiKeyResult,
  PlanDays,
  Save,
  ShortcutState,
  TodayView
} from '@shared/types'
import { isAppearance, readAppearance, writeAppearance } from './appearance'
import type { FoldersRepo } from './db/folders'
import type { SettingsStore } from './db/settings'
import type { PlansRepo } from './db/plans'
import type { SavesRepo } from './db/saves'
import { MAX_INSTRUCTION, type Arranger } from './ai/arrange'
import { KeyError, type KeyStore } from './ai/keyStore'
import {
  deleteFolderCopy,
  deletePlanCopy,
  deleteSaveCopy,
  deleteSavesCopy,
  type ConfirmCopy
} from './confirmCopy'
import { deleteSave } from './library/deleteSave'
import type { HighlightSlot } from './highlight'
import type { JobQueue } from './jobs/queue'
import type { Navigation, NavigationTarget } from './navigation'
import { extractUrl } from './links/extractUrl'
import { parseLink } from './links/parseLink'
import { menuTemplate } from './planMenu'
import {
  bulkMenuTemplate,
  folderPickTemplate,
  folderRowTemplate,
  saveMenuTemplate
} from './saveMenu'
import { saveScreenshot } from './screenshots'
import type { ShortcutManager } from './shortcut'
import type { MainWindow } from './windows/mainWindow'
import type { SaveWindow } from './windows/saveWindow'
import type { SettingsWindow } from './windows/settingsWindow'

const MAX_QUERY = 500
const MAX_PLAN_SAVES = 500
const MAX_TITLE = 200

/** Cancel is the default, so Return never deletes. */
async function confirmDelete(window: BrowserWindow | null, copy: ConfirmCopy): Promise<boolean> {
  const options = { type: 'warning' as const, ...copy, buttons: ['Delete', 'Cancel'] }
  const { response } = window
    ? await dialog.showMessageBox(window, { ...options, defaultId: 1, cancelId: 1 })
    : await dialog.showMessageBox({ ...options, defaultId: 1, cancelId: 1 })
  return response === 0
}

interface IpcDeps {
  saves: SavesRepo
  plans: PlansRepo
  folders: FoldersRepo
  arranger: Arranger
  search(query: string): Promise<string[]>
  mediaRoot: string
  queue: JobQueue
  shortcuts: ShortcutManager
  saveWindow: SaveWindow
  mainWindow: MainWindow
  highlight: HighlightSlot
  navigation: Navigation
  keys: KeyStore
  settingsWindow: SettingsWindow
  settings: SettingsStore
  library: {
    exportTo(window: BrowserWindow | null): Promise<boolean>
    importFrom(window: BrowserWindow | null): Promise<ImportSummary | null>
  }
  onSaveWindowShown(): void
}

const MAX_KEY = 512

export function registerIpc({
  saves,
  plans,
  folders,
  arranger,
  search,
  mediaRoot,
  queue,
  shortcuts,
  saveWindow,
  mainWindow,
  highlight,
  navigation,
  keys,
  settingsWindow,
  settings,
  library,
  onSaveWindowShown
}: IpcDeps): void {
  function afterSave(result: CreateSaveResult): CreateSaveResult {
    if (!result.ok) return result
    saveWindow.hide()
    if (result.duplicate) {
      highlight.set(result.save.id)
      mainWindow.show()
    }
    mainWindow.send(CHANNELS.savesChanged, undefined)
    return result
  }

  ipcMain.handle(CHANNELS.savesList, (): Save[] => saves.list())
  ipcMain.handle(CHANNELS.savesSearch, async (_event, query: unknown): Promise<string[]> =>
    typeof query === 'string' && query.length <= MAX_QUERY ? search(query) : []
  )
  ipcMain.handle(CHANNELS.savesTakeHighlight, (): string | null => highlight.take())
  ipcMain.handle(CHANNELS.appTakeNavigation, (): NavigationTarget | null => navigation.take())

  ipcMain.handle(
    CHANNELS.savesCreateLink,
    (_event, input: { url: string; note: string }): CreateSaveResult => {
      const result = saves.createLink({
        url: String(input?.url ?? ''),
        note: String(input?.note ?? '')
      })
      if (result.ok && !result.duplicate) queue.enqueue(result.save.id)
      if (result.ok && result.noteAdded) queue.enqueueFrom(result.save.id, 'understand')
      return afterSave(result)
    }
  )

  ipcMain.handle(
    CHANNELS.savesCreateScreenshot,
    (_event, input: { image: unknown; url: string; note: string }): CreateSaveResult => {
      const result = saveScreenshot(
        { saves, mediaRoot, enqueue: (id) => queue.enqueue(id) },
        { image: input?.image, url: String(input?.url ?? ''), note: String(input?.note ?? '') }
      )
      if (result.ok && result.noteAdded && !result.attached) {
        queue.enqueueFrom(result.save.id, 'understand')
      }
      return afterSave(result)
    }
  )

  ipcMain.handle(CHANNELS.savesRetry, (_event, id: string): void => {
    if (!saves.get(String(id))) return
    queue.enqueue(String(id))
    mainWindow.send(CHANNELS.savesChanged, undefined)
  })

  ipcMain.handle(
    CHANNELS.savesEdit,
    (_event, id: unknown, change: { title?: unknown; note?: unknown } | undefined): Save | null => {
      const { title, note } = change ?? {}
      if (typeof id !== 'string') return null
      if (title !== undefined && (typeof title !== 'string' || title.trim().length > MAX_TITLE)) {
        return null
      }
      if (note !== undefined && typeof note !== 'string') return null
      const before = saves.get(id)
      const after = before && saves.edit(id, { title, note })
      if (!before || !after) return null
      // A note feeds the summary and tags. A title only feeds search.
      if (after.note !== before.note) queue.enqueueFrom(id, 'understand')
      else if (after.title !== before.title) queue.enqueueFrom(id, 'embed')
      mainWindow.send(CHANNELS.savesChanged, undefined)
      return after
    }
  )

  async function removeSave(window: BrowserWindow | null, save: Save): Promise<boolean> {
    const inPlans = plans.ofSave(save.id).map((plan) => plan.name)
    if (!(await confirmDelete(window, deleteSaveCopy(saveName(save), inPlans)))) return false
    const removed = deleteSave({ saves, mediaRoot }, save.id)
    if (removed) mainWindow.send(CHANNELS.savesChanged, undefined)
    return removed
  }

  /** Asks once for all of them. Returns how many were deleted. */
  async function removeSaves(window: BrowserWindow | null, ids: string[]): Promise<number> {
    const found = ids.flatMap((id) => saves.get(id) ?? [])
    if (found.length === 0) return 0
    if (found.length === 1) return (await removeSave(window, found[0])) ? 1 : 0
    const inPlans = [...new Set(found.flatMap((save) => plans.ofSave(save.id).map((p) => p.name)))]
    if (!(await confirmDelete(window, deleteSavesCopy(found.length, inPlans)))) return 0
    const removed = found.filter((save) => deleteSave({ saves, mediaRoot }, save.id)).length
    if (removed) mainWindow.send(CHANNELS.savesChanged, undefined)
    return removed
  }

  const asIds = (value: unknown): string[] | null =>
    Array.isArray(value) && value.length <= MAX_PLAN_SAVES ? value.map(String) : null

  ipcMain.handle(CHANNELS.savesRemoveMany, async (event, ids: unknown): Promise<number> => {
    const list = asIds(ids)
    return list ? removeSaves(BrowserWindow.fromWebContents(event.sender), list) : 0
  })

  ipcMain.handle(CHANNELS.savesRemove, async (event, id: unknown): Promise<boolean> => {
    const save = typeof id === 'string' ? saves.get(id) : null
    return save ? removeSave(BrowserWindow.fromWebContents(event.sender), save) : false
  })

  /** Folders that don't already hold every one of these saves. */
  const foldersFor = (ids: string[]): Folder[] => {
    const filed = ids.map((id) => saves.get(id)?.folderIds ?? [])
    return folders.list().filter((folder) => !filed.every((held) => held.includes(folder.id)))
  }

  ipcMain.handle(
    CHANNELS.savesCardMenu,
    (event, id: unknown, selected?: unknown): Promise<void> => {
      const save = typeof id === 'string' ? saves.get(id) : null
      const window = BrowserWindow.fromWebContents(event.sender)
      if (!save || !window) return Promise.resolve()
      const picked = asIds(selected)
      // Right-clicking one of several selected cards acts on all of them.
      const many = picked && picked.length > 1 && picked.includes(save.id) ? picked : null
      const template = many
        ? bulkMenuTemplate(many.length, foldersFor(many), {
            pick: (folderId) => changed(folders.add(folderId, many)),
            newFolder: () => event.sender.send(CHANNELS.foldersNewRequested, many),
            remove: () => void removeSaves(window, many)
          })
        : singleMenu(event, window, save)
      return new Promise((resolve) =>
        Menu.buildFromTemplate(template).popup({ window, callback: () => resolve() })
      )
    }
  )

  function singleMenu(
    event: Electron.IpcMainInvokeEvent,
    window: BrowserWindow,
    save: Save
  ): Electron.MenuItemConstructorOptions[] {
    return saveMenuTemplate(
      {
        hasLink: save.url !== null && parseLink(save.url) !== null,
        folders: folders.list().map((folder) => ({
          id: folder.id,
          name: folder.name,
          checked: save.folderIds.includes(folder.id)
        }))
      },
      {
        openOriginal: () => void shell.openExternal(save.url!),
        edit: () => event.sender.send(CHANNELS.savesEditRequested, save.id),
        remove: () => void removeSave(window, save),
        toggleFolder: (folderId) =>
          changed(
            save.folderIds.includes(folderId)
              ? folders.remove(folderId, save.id)
              : folders.add(folderId, [save.id])
          ),
        newFolder: () => event.sender.send(CHANNELS.foldersNewRequested, [save.id])
      }
    )
  }

  // Takes an id, never a URL, so a window cannot ask the system to open an arbitrary address.
  ipcMain.handle(CHANNELS.savesOpenOriginal, async (_event, id: string): Promise<void> => {
    const url = saves.get(String(id))?.url
    if (url && parseLink(url)) await shell.openExternal(url)
  })

  ipcMain.handle(CHANNELS.saveWindowOpenWith, (_event, text: string): boolean => {
    const url = extractUrl(String(text ?? ''))
    if (!url) return false
    saveWindow.open(url)
    return true
  })
  ipcMain.on(CHANNELS.saveWindowOpenBlank, () => saveWindow.open(null))
  ipcMain.on(CHANNELS.saveWindowOpenWithImage, (_event, image: unknown) => {
    if (image instanceof Uint8Array) saveWindow.open(null, image)
  })
  ipcMain.on(CHANNELS.saveWindowClose, () => saveWindow.hide())
  ipcMain.on(CHANNELS.saveWindowShown, () => onSaveWindowShown())

  ipcMain.handle(CHANNELS.plansToday, (): TodayView => plans.today(localDay(new Date())))

  ipcMain.handle(
    CHANNELS.plansCreate,
    (_event, input: Partial<CreatePlanInput> | undefined): CreatePlanResult => {
      const saveIds = input?.saveIds
      if (!Array.isArray(saveIds) || saveIds.length > MAX_PLAN_SAVES) {
        return { ok: false, error: 'invalid' }
      }
      const minutes = input?.dailyMinutes
      const result = plans.create({
        name: String(input?.name ?? ''),
        startDay: String(input?.startDay ?? ''),
        endDay: String(input?.endDay ?? ''),
        dailyMinutes: minutes === null || minutes === undefined ? null : Number(minutes),
        reminderTime: String(input?.reminderTime ?? '09:00'),
        saveIds: saveIds.map(String)
      })
      if (result.ok) mainWindow.send(CHANNELS.savesChanged, undefined)
      return result
    }
  )

  ipcMain.handle(CHANNELS.plansSetDone, (_event, itemId: string, done: boolean): void => {
    plans.setDone(String(itemId), done === true)
    mainWindow.send(CHANNELS.savesChanged, undefined)
  })

  const today = (): string => localDay(new Date())
  const changed = (ok: boolean): boolean => {
    if (ok) mainWindow.send(CHANNELS.savesChanged, undefined)
    return ok
  }

  ipcMain.handle(CHANNELS.plansGet, (_event, planId: string): PlanDays | null =>
    plans.get(String(planId), today())
  )
  ipcMain.handle(
    CHANNELS.plansMove,
    (_event, itemId: string, day: string, index: unknown): boolean =>
      Number.isInteger(index) &&
      changed(plans.move(String(itemId), String(day), index as number, today()))
  )
  ipcMain.handle(
    CHANNELS.plansAdd,
    (_event, planId: string, saveId: string, day: string, index: unknown): boolean =>
      Number.isInteger(index) &&
      changed(plans.add(String(planId), String(saveId), String(day), index as number, today()))
  )
  ipcMain.handle(CHANNELS.plansRemove, (_event, itemId: string): boolean =>
    changed(plans.remove(String(itemId)))
  )
  ipcMain.handle(CHANNELS.plansSetReminder, (_event, planId: string, time: string): boolean =>
    changed(plans.setReminder(String(planId), String(time), localTime(new Date())))
  )

  ipcMain.handle(
    CHANNELS.plansArrange,
    async (_event, planId: unknown, instruction: unknown): Promise<ArrangeResult> => {
      if (typeof planId !== 'string' || typeof instruction !== 'string') {
        return { ok: false, error: 'invalid' }
      }
      if (instruction.length > MAX_INSTRUCTION) return { ok: false, error: 'invalid' }
      const result = await arranger.arrange(planId, instruction)
      changed(result.ok)
      return result
    }
  )
  ipcMain.on(CHANNELS.plansStopArrange, (_event, planId: unknown) => {
    if (typeof planId === 'string') arranger.stop(planId)
  })
  ipcMain.handle(
    CHANNELS.plansUndoArrange,
    (_event, planId: unknown): boolean =>
      typeof planId === 'string' && changed(arranger.undo(planId))
  )

  ipcMain.handle(CHANNELS.plansItemMenu, (event, itemId: string): Promise<void> => {
    const id = String(itemId)
    const window = BrowserWindow.fromWebContents(event.sender)
    const planId = plans.planOf(id)
    const days = planId ? plans.get(planId, today()) : null
    if (!window || !days) return Promise.resolve()
    const template = menuTemplate(days, id, today(), {
      move: (day) => {
        const length = days.days.find((entry) => entry.day === day)?.items.length ?? 0
        changed(plans.move(id, day, length, today()))
      },
      remove: () => changed(plans.remove(id))
    })
    return new Promise((resolve) =>
      Menu.buildFromTemplate(template).popup({ window, callback: () => resolve() })
    )
  })

  ipcMain.handle(CHANNELS.plansOfSave, (_event, saveId: unknown) =>
    typeof saveId === 'string' ? plans.ofSave(saveId) : []
  )

  ipcMain.handle(CHANNELS.plansPlanMenu, (event, planId: unknown): Promise<void> => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const days = typeof planId === 'string' ? plans.get(planId, today()) : null
    if (!window || !days) return Promise.resolve()
    const { plan } = days
    const count = days.days.reduce((sum, day) => sum + day.items.length, 0)
    const deletePlan = async (): Promise<void> => {
      if (await confirmDelete(window, deletePlanCopy(plan.name, count))) {
        changed(plans.delete(plan.id))
      }
    }
    const template = [{ label: 'Delete plan…', click: () => void deletePlan() }]
    return new Promise((resolve) =>
      Menu.buildFromTemplate(template).popup({ window, callback: () => resolve() })
    )
  })

  const named = (result: FolderNameResult): FolderNameResult => {
    changed(result.ok)
    return result
  }
  const savesIn = (folderId: string): number =>
    saves.list().filter((save) => save.folderIds.includes(folderId)).length

  ipcMain.handle(CHANNELS.foldersList, (): Folder[] => folders.list())
  ipcMain.handle(CHANNELS.foldersCreate, (_event, name: unknown): FolderNameResult =>
    named(folders.create(String(name ?? '')))
  )
  ipcMain.handle(CHANNELS.foldersRename, (_event, id: unknown, name: unknown): FolderNameResult =>
    named(folders.rename(String(id), String(name ?? '')))
  )
  ipcMain.handle(CHANNELS.foldersAdd, (_event, folderId: unknown, saveIds: unknown): boolean => {
    if (!Array.isArray(saveIds) || saveIds.length > MAX_PLAN_SAVES) return false
    return changed(folders.add(String(folderId), saveIds.map(String)))
  })
  ipcMain.handle(CHANNELS.foldersRemove, (_event, folderId: unknown, saveId: unknown): boolean =>
    changed(folders.remove(String(folderId), String(saveId)))
  )

  ipcMain.handle(CHANNELS.foldersRowMenu, (event, id: unknown): Promise<void> => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const folder = typeof id === 'string' ? folders.get(id) : null
    if (!window || !folder) return Promise.resolve()
    const remove = async (): Promise<void> => {
      if (await confirmDelete(window, deleteFolderCopy(folder.name, savesIn(folder.id)))) {
        changed(folders.delete(folder.id))
      }
    }
    const template = folderRowTemplate({
      rename: () => event.sender.send(CHANNELS.foldersRenameRequested, folder.id),
      remove: () => void remove()
    })
    return new Promise((resolve) =>
      Menu.buildFromTemplate(template).popup({ window, callback: () => resolve() })
    )
  })

  ipcMain.handle(CHANNELS.foldersPickMenu, (event, saveIds: unknown): Promise<void> => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window || !Array.isArray(saveIds) || saveIds.length > MAX_PLAN_SAVES) {
      return Promise.resolve()
    }
    const ids = saveIds.map(String)
    const template = folderPickTemplate(foldersFor(ids), {
      pick: (folderId) => changed(folders.add(folderId, ids)),
      newFolder: () => event.sender.send(CHANNELS.foldersNewRequested, ids)
    })
    return new Promise((resolve) =>
      Menu.buildFromTemplate(template).popup({ window, callback: () => resolve() })
    )
  })

  ipcMain.on(CHANNELS.settingsOpen, () => settingsWindow.show())
  ipcMain.handle(CHANNELS.settingsGeminiKeyState, (): GeminiKeyState => keys.state())
  const fromSettings = (event: Electron.IpcMainInvokeEvent): boolean => {
    try {
      return new URL(event.senderFrame?.url ?? '').hash === '#/settings'
    } catch {
      return false
    }
  }
  ipcMain.handle(CHANNELS.settingsSetGeminiKey, (event, key: unknown): SetGeminiKeyResult => {
    if (!fromSettings(event)) throw new Error('Not allowed')
    if (typeof key !== 'string' || key.length > MAX_KEY) return { ok: false, reason: 'invalid' }
    try {
      keys.set(key)
    } catch (error) {
      if (error instanceof KeyError) return { ok: false, reason: error.reason }
      // eslint-disable-next-line preserve-caught-error -- the cause can quote the key
      throw new Error('Could not save the key')
    }
    // Saves processed without a key get their description and embedding now.
    const describe = new Set(saves.withoutDescription())
    for (const id of describe) queue.enqueueFrom(id, 'describe')
    for (const id of saves.withoutEmbedding()) if (!describe.has(id)) queue.enqueueFrom(id, 'embed')
    mainWindow.send(CHANNELS.savesChanged, undefined)
    return { ok: true, state: keys.state() }
  })
  ipcMain.handle(CHANNELS.settingsClearGeminiKey, (event): GeminiKeyState => {
    if (!fromSettings(event)) throw new Error('Not allowed')
    keys.clear()
    return keys.state()
  })

  ipcMain.handle(CHANNELS.settingsAppearance, (): Appearance => readAppearance(settings))
  ipcMain.handle(CHANNELS.settingsSetAppearance, (event, value: unknown): Appearance => {
    if (!fromSettings(event)) throw new Error('Not allowed')
    if (isAppearance(value)) {
      writeAppearance(settings, value)
      nativeTheme.themeSource = value
    }
    return readAppearance(settings)
  })
  ipcMain.handle(CHANNELS.settingsExportLibrary, (event): Promise<boolean> => {
    if (!fromSettings(event)) throw new Error('Not allowed')
    return library.exportTo(BrowserWindow.fromWebContents(event.sender))
  })
  ipcMain.handle(CHANNELS.settingsImportLibrary, (event): Promise<ImportSummary | null> => {
    if (!fromSettings(event)) throw new Error('Not allowed')
    return library.importFrom(BrowserWindow.fromWebContents(event.sender))
  })

  ipcMain.handle(CHANNELS.shortcutGet, (): ShortcutState => shortcuts.get())
  ipcMain.handle(CHANNELS.shortcutSet, (_event, accelerator: string): ShortcutState =>
    shortcuts.change(String(accelerator))
  )
}
