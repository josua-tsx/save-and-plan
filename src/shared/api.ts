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
  Platform,
  Save,
  ShortcutState,
  TodayView
} from './types'

/** Everything a window can ask the main process to do. Exposed as `window.api`. */
export interface Api {
  saves: {
    list(): Promise<Save[]>
    /** IDs of the saves matching what someone typed, best match first. */
    search(query: string): Promise<string[]>
    createLink(input: { url: string; note: string }): Promise<CreateSaveResult>
    /** Saves an image, with the post's link when given. A known link gets the image attached. */
    createScreenshot(input: {
      image: Uint8Array
      url: string
      note: string
    }): Promise<CreateSaveResult>
    openOriginal(id: string): Promise<void>
    /** Starts the save's processing over, as a partial card's Retry does. */
    retry(id: string): Promise<void>
    /** An empty title goes back to the extracted one. Null when refused or the save is gone. */
    edit(id: string, change: { title?: string; note?: string }): Promise<Save | null>
    /** Asks first in a native dialog. True once the save and its images are gone. */
    remove(id: string): Promise<boolean>
    /** One confirmation for all of them. Resolves with how many were deleted. */
    removeMany(ids: string[]): Promise<number>
    /** The card's right-click menu. Pass the selection so a selected card acts on all of it. Edit arrives through `onEdit`. Resolves when the menu closes. */
    cardMenu(id: string, selected?: string[]): Promise<void>
    onEdit(cb: (id: string) => void): () => void
    /** Fires after any save is created or found again. Reload, then call `takeHighlight`. */
    onChanged(cb: () => void): () => void
    /** The save to point out as "Already saved", if one is waiting. Returned once. */
    takeHighlight(): Promise<string | null>
  }
  saveWindow: {
    onOpen(
      cb: (p: { url: string | null; platform: Platform | null; image: Uint8Array | null }) => void
    ): () => void
    openWith(text: string): Promise<boolean>
    /** Opens the save window with an image attached, as dropping a screenshot does. */
    openWithImage(image: Uint8Array): void
    /** Opens the save window with an empty link field, as the sidebar's "Save a link" does. */
    openBlank(): void
    close(): void
    shown(): void
  }
  /** Writes here also fire `saves.onChanged`, since they change a save's done and planned flags. */
  plans: {
    /** Today's items by plan, after moving unchecked items from past days to today. */
    today(): Promise<TodayView>
    create(input: CreatePlanInput): Promise<CreatePlanResult>
    setDone(itemId: string, done: boolean): Promise<void>
    /** The whole plan, day by day. Null when the plan no longer exists. */
    get(planId: string): Promise<PlanDays | null>
    /** False when refused: a done item, a past day, or past the 60-day limit. */
    move(itemId: string, day: string, index: number): Promise<boolean>
    add(planId: string, saveId: string, day: string, index: number): Promise<boolean>
    remove(itemId: string): Promise<boolean>
    /** False when the time is not HH:MM or the plan is gone. */
    setReminder(planId: string, time: string): Promise<boolean>
    /** Shows the card's native menu and applies the choice. Resolves when the menu closes. */
    itemMenu(itemId: string): Promise<void>
    /** The plan's native menu, with "Delete plan…". Resolves when the menu closes. */
    planMenu(planId: string): Promise<void>
    /** The plans holding the save, oldest first. */
    ofSave(saveId: string): Promise<{ id: string; name: string }[]>
    /** Asks Gemini to move the plan's unfinished items to days that fit the instruction. */
    arrange(planId: string, instruction: string): Promise<ArrangeResult>
    stopArrange(planId: string): void
    /** Puts back the last arrangement. False when there is none or it no longer applies. */
    undoArrange(planId: string): Promise<boolean>
  }
  /** Writes here also fire `saves.onChanged`, since they change a save's folder IDs. */
  folders: {
    /** By name, ignoring case. */
    list(): Promise<Folder[]>
    create(name: string): Promise<FolderNameResult>
    rename(id: string, name: string): Promise<FolderNameResult>
    /** False for an unknown folder. Saves already filed stay as they are. */
    add(folderId: string, saveIds: string[]): Promise<boolean>
    remove(folderId: string, saveId: string): Promise<boolean>
    /** The sidebar row's menu. Rename arrives through `onRenameRequested`. */
    rowMenu(id: string): Promise<void>
    /** Files the saves in the folder picked. "New folder…" arrives through `onNewRequested`. */
    pickMenu(saveIds: string[]): Promise<void>
    /** Asks for a new folder, then files these saves in it. */
    onNewRequested(cb: (saveIds: string[]) => void): () => void
    onRenameRequested(cb: (id: string) => void): () => void
  }
  shortcut: {
    get(): Promise<ShortcutState>
    set(accelerator: string): Promise<ShortcutState>
  }
  settings: {
    openWindow(): void
    geminiKeyState(): Promise<GeminiKeyState>
    /** Never returns the key. Only the settings window may call this and `clearGeminiKey`. */
    setGeminiKey(key: string): Promise<SetGeminiKeyResult>
    clearGeminiKey(): Promise<GeminiKeyState>
    appearance(): Promise<Appearance>
    /** Applies to every window at once. Only the settings window may call this and the two below. */
    setAppearance(value: Appearance): Promise<Appearance>
    /** Asks for a folder, writes the export there, and reveals it. False when cancelled or failed. */
    exportLibrary(): Promise<boolean>
    /** Asks for an export folder and adds what's new. Null when cancelled. */
    importLibrary(): Promise<ImportSummary | null>
  }
  app: {
    /** The view a notification click asked for, once. The library asks after every load. */
    takeNavigation(): Promise<'today' | null>
    onNavigate(cb: (view: 'today') => void): () => void
  }
}

export const CHANNELS = {
  savesList: 'saves:list',
  savesSearch: 'saves:search',
  plansToday: 'plans:today',
  plansCreate: 'plans:create',
  plansSetDone: 'plans:setDone',
  plansGet: 'plans:get',
  plansMove: 'plans:move',
  plansAdd: 'plans:add',
  plansRemove: 'plans:remove',
  plansItemMenu: 'plans:itemMenu',
  plansPlanMenu: 'plans:planMenu',
  plansOfSave: 'plans:ofSave',
  plansSetReminder: 'plans:setReminder',
  plansArrange: 'plans:arrange',
  plansStopArrange: 'plans:stopArrange',
  plansUndoArrange: 'plans:undoArrange',
  savesCreateLink: 'saves:createLink',
  savesCreateScreenshot: 'saves:createScreenshot',
  savesOpenOriginal: 'saves:openOriginal',
  savesRetry: 'saves:retry',
  savesEdit: 'saves:edit',
  savesRemove: 'saves:remove',
  savesRemoveMany: 'saves:removeMany',
  savesCardMenu: 'saves:cardMenu',
  savesEditRequested: 'saves:editRequested',
  savesChanged: 'saves:changed',
  savesTakeHighlight: 'saves:takeHighlight',
  foldersList: 'folders:list',
  foldersCreate: 'folders:create',
  foldersRename: 'folders:rename',
  foldersAdd: 'folders:add',
  foldersRemove: 'folders:remove',
  foldersRowMenu: 'folders:rowMenu',
  foldersPickMenu: 'folders:pickMenu',
  foldersNewRequested: 'folders:newRequested',
  foldersRenameRequested: 'folders:renameRequested',
  saveWindowOpen: 'saveWindow:open',
  saveWindowOpenWith: 'saveWindow:openWith',
  saveWindowOpenBlank: 'saveWindow:openBlank',
  saveWindowOpenWithImage: 'saveWindow:openWithImage',
  saveWindowClose: 'saveWindow:close',
  saveWindowShown: 'saveWindow:shown',
  shortcutGet: 'shortcut:get',
  shortcutSet: 'shortcut:set',
  settingsOpen: 'settings:open',
  settingsGeminiKeyState: 'settings:geminiKeyState',
  settingsSetGeminiKey: 'settings:setGeminiKey',
  settingsClearGeminiKey: 'settings:clearGeminiKey',
  settingsAppearance: 'settings:appearance',
  settingsSetAppearance: 'settings:setAppearance',
  settingsExportLibrary: 'settings:exportLibrary',
  settingsImportLibrary: 'settings:importLibrary',
  appTakeNavigation: 'app:takeNavigation',
  appNavigate: 'app:navigate'
} as const
