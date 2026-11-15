import { ipcMain, shell } from 'electron'
import { CHANNELS } from '@shared/api'
import type { CreateSaveResult, Save, ShortcutState } from '@shared/types'
import type { SavesRepo } from './db/saves'
import type { HighlightSlot } from './highlight'
import type { JobQueue } from './jobs/queue'
import { extractUrl } from './links/extractUrl'
import { parseLink } from './links/parseLink'
import type { ShortcutManager } from './shortcut'
import type { MainWindow } from './windows/mainWindow'
import type { SaveWindow } from './windows/saveWindow'

interface IpcDeps {
  saves: SavesRepo
  queue: JobQueue
  shortcuts: ShortcutManager
  saveWindow: SaveWindow
  mainWindow: MainWindow
  highlight: HighlightSlot
  onSaveWindowShown(): void
}

export function registerIpc({
  saves,
  queue,
  shortcuts,
  saveWindow,
  mainWindow,
  highlight,
  onSaveWindowShown
}: IpcDeps): void {
  ipcMain.handle(CHANNELS.savesList, (): Save[] => saves.list())
  ipcMain.handle(CHANNELS.savesTakeHighlight, (): string | null => highlight.take())

  ipcMain.handle(
    CHANNELS.savesCreateLink,
    (_event, input: { url: string; note: string }): CreateSaveResult => {
      const result = saves.createLink({
        url: String(input?.url ?? ''),
        note: String(input?.note ?? '')
      })
      if (!result.ok) return result
      saveWindow.hide()
      if (result.duplicate) {
        highlight.set(result.save.id)
        mainWindow.show()
      } else {
        queue.enqueue(result.save.id)
      }
      mainWindow.send(CHANNELS.savesChanged, undefined)
      return result
    }
  )

  ipcMain.handle(CHANNELS.savesRetry, (_event, id: string): void => {
    if (!saves.get(String(id))) return
    queue.enqueue(String(id))
    mainWindow.send(CHANNELS.savesChanged, undefined)
  })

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
  ipcMain.on(CHANNELS.saveWindowClose, () => saveWindow.hide())
  ipcMain.on(CHANNELS.saveWindowShown, () => onSaveWindowShown())

  ipcMain.handle(CHANNELS.shortcutGet, (): ShortcutState => shortcuts.get())
  ipcMain.handle(CHANNELS.shortcutSet, (_event, accelerator: string): ShortcutState =>
    shortcuts.change(String(accelerator))
  )
}
