import type { CreateSaveResult, Platform, Save, ShortcutState } from './types'

/** Everything a window can ask the main process to do. Exposed as `window.api`. */
export interface Api {
  saves: {
    list(): Promise<Save[]>
    createLink(input: { url: string; note: string }): Promise<CreateSaveResult>
    openOriginal(id: string): Promise<void>
    /** Starts the save's processing over, as a partial card's Retry does. */
    retry(id: string): Promise<void>
    /** Fires after any save is created or found again. Reload, then call `takeHighlight`. */
    onChanged(cb: () => void): () => void
    /** The save to point out as "Already saved", if one is waiting. Returned once. */
    takeHighlight(): Promise<string | null>
  }
  saveWindow: {
    onOpen(cb: (p: { url: string | null; platform: Platform | null }) => void): () => void
    openWith(text: string): Promise<boolean>
    /** Opens the save window with an empty link field, as the sidebar's "Save a link" does. */
    openBlank(): void
    close(): void
    shown(): void
  }
  shortcut: {
    get(): Promise<ShortcutState>
    set(accelerator: string): Promise<ShortcutState>
  }
}

export const CHANNELS = {
  savesList: 'saves:list',
  savesCreateLink: 'saves:createLink',
  savesOpenOriginal: 'saves:openOriginal',
  savesRetry: 'saves:retry',
  savesChanged: 'saves:changed',
  savesTakeHighlight: 'saves:takeHighlight',
  saveWindowOpen: 'saveWindow:open',
  saveWindowOpenWith: 'saveWindow:openWith',
  saveWindowOpenBlank: 'saveWindow:openBlank',
  saveWindowClose: 'saveWindow:close',
  saveWindowShown: 'saveWindow:shown',
  shortcutGet: 'shortcut:get',
  shortcutSet: 'shortcut:set'
} as const
