import { ipcMain, shell } from 'electron'
import { CHANNELS } from '@shared/api'
import type { CreateLinkResult, Save, ShortcutState } from '@shared/types'
import type { SavesRepo } from './db/saves'
import { extractUrl } from './links/extractUrl'
import { parseLink } from './links/parseLink'
import type { ShortcutManager } from './shortcut'
import type { MainWindow } from './windows/mainWindow'
import type { SaveWindow } from './windows/saveWindow'

interface IpcDeps {
  saves: SavesRepo
  shortcuts: ShortcutManager
  saveWindow: SaveWindow
  mainWindow: MainWindow
  onSaveWindowShown(): void
}

export function registerIpc({
  saves,
  shortcuts,
  saveWindow,
  mainWindow,
  onSaveWindowShown
}: IpcDeps): void {
  ipcMain.handle(CHANNELS.savesList, (): Save[] => saves.list())

  ipcMain.handle(
    CHANNELS.savesCreateLink,
    (_event, input: { url: string; note: string }): CreateLinkResult => {
      const result = saves.createLink({
        url: String(input?.url ?? ''),
        note: String(input?.note ?? '')
      })
      if (!result.ok) return result
      saveWindow.hide()
      if (result.duplicate) mainWindow.show()
      mainWindow.send(CHANNELS.savesChanged, {
        highlightId: result.duplicate ? result.save.id : null
      })
      return result
    }
  )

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
  ipcMain.on(CHANNELS.saveWindowClose, () => saveWindow.hide())
  ipcMain.on(CHANNELS.saveWindowShown, () => onSaveWindowShown())

  ipcMain.handle(CHANNELS.shortcutGet, (): ShortcutState => shortcuts.get())
  ipcMain.handle(CHANNELS.shortcutSet, (_event, accelerator: string): ShortcutState =>
    shortcuts.change(String(accelerator))
  )
}
