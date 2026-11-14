import type { CreateLinkResult, Save, ShortcutState } from './types'

/** Everything a window can ask the main process to do. Exposed as `window.api`. */
export interface Api {
  saves: {
    list(): Promise<Save[]>
    createLink(input: { url: string; note: string }): Promise<CreateLinkResult>
    openOriginal(id: string): Promise<void>
    onChanged(cb: (e: { highlightId: string | null }) => void): () => void
  }
  saveWindow: {
    onOpen(cb: (p: { url: string | null }) => void): () => void
    openWith(text: string): Promise<boolean>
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
  savesChanged: 'saves:changed',
  saveWindowOpen: 'saveWindow:open',
  saveWindowOpenWith: 'saveWindow:openWith',
  saveWindowClose: 'saveWindow:close',
  saveWindowShown: 'saveWindow:shown',
  shortcutGet: 'shortcut:get',
  shortcutSet: 'shortcut:set'
} as const
