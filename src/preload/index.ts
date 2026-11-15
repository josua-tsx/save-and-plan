import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, type Api } from '@shared/api'

function on<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: Api = {
  saves: {
    list: () => ipcRenderer.invoke(CHANNELS.savesList),
    search: (query) => ipcRenderer.invoke(CHANNELS.savesSearch, query),
    createLink: (input) => ipcRenderer.invoke(CHANNELS.savesCreateLink, input),
    createScreenshot: (input) => ipcRenderer.invoke(CHANNELS.savesCreateScreenshot, input),
    openOriginal: (id) => ipcRenderer.invoke(CHANNELS.savesOpenOriginal, id),
    retry: (id) => ipcRenderer.invoke(CHANNELS.savesRetry, id),
    edit: (id, change) => ipcRenderer.invoke(CHANNELS.savesEdit, id, change),
    remove: (id) => ipcRenderer.invoke(CHANNELS.savesRemove, id),
    removeMany: (ids) => ipcRenderer.invoke(CHANNELS.savesRemoveMany, ids),
    cardMenu: (id, selected) => ipcRenderer.invoke(CHANNELS.savesCardMenu, id, selected),
    onEdit: (cb) => on<string>(CHANNELS.savesEditRequested, cb),
    onChanged: (cb) => on<void>(CHANNELS.savesChanged, () => cb()),
    takeHighlight: () => ipcRenderer.invoke(CHANNELS.savesTakeHighlight)
  },
  saveWindow: {
    onOpen: (cb) => on(CHANNELS.saveWindowOpen, cb),
    openWith: (text) => ipcRenderer.invoke(CHANNELS.saveWindowOpenWith, text),
    openBlank: () => ipcRenderer.send(CHANNELS.saveWindowOpenBlank),
    openWithImage: (image) => ipcRenderer.send(CHANNELS.saveWindowOpenWithImage, image),
    close: () => ipcRenderer.send(CHANNELS.saveWindowClose),
    shown: () => ipcRenderer.send(CHANNELS.saveWindowShown)
  },
  plans: {
    today: () => ipcRenderer.invoke(CHANNELS.plansToday),
    create: (input) => ipcRenderer.invoke(CHANNELS.plansCreate, input),
    setDone: (itemId, done) => ipcRenderer.invoke(CHANNELS.plansSetDone, itemId, done),
    get: (planId) => ipcRenderer.invoke(CHANNELS.plansGet, planId),
    move: (itemId, day, index) => ipcRenderer.invoke(CHANNELS.plansMove, itemId, day, index),
    add: (planId, saveId, day, index) =>
      ipcRenderer.invoke(CHANNELS.plansAdd, planId, saveId, day, index),
    remove: (itemId) => ipcRenderer.invoke(CHANNELS.plansRemove, itemId),
    itemMenu: (itemId) => ipcRenderer.invoke(CHANNELS.plansItemMenu, itemId),
    planMenu: (planId) => ipcRenderer.invoke(CHANNELS.plansPlanMenu, planId),
    ofSave: (saveId) => ipcRenderer.invoke(CHANNELS.plansOfSave, saveId),
    setReminder: (planId, time) => ipcRenderer.invoke(CHANNELS.plansSetReminder, planId, time),
    arrange: (planId, instruction) =>
      ipcRenderer.invoke(CHANNELS.plansArrange, planId, instruction),
    stopArrange: (planId) => ipcRenderer.send(CHANNELS.plansStopArrange, planId),
    undoArrange: (planId) => ipcRenderer.invoke(CHANNELS.plansUndoArrange, planId)
  },
  folders: {
    list: () => ipcRenderer.invoke(CHANNELS.foldersList),
    create: (name) => ipcRenderer.invoke(CHANNELS.foldersCreate, name),
    rename: (id, name) => ipcRenderer.invoke(CHANNELS.foldersRename, id, name),
    add: (folderId, saveIds) => ipcRenderer.invoke(CHANNELS.foldersAdd, folderId, saveIds),
    remove: (folderId, saveId) => ipcRenderer.invoke(CHANNELS.foldersRemove, folderId, saveId),
    rowMenu: (id) => ipcRenderer.invoke(CHANNELS.foldersRowMenu, id),
    pickMenu: (saveIds) => ipcRenderer.invoke(CHANNELS.foldersPickMenu, saveIds),
    onNewRequested: (cb) => on<string[]>(CHANNELS.foldersNewRequested, cb),
    onRenameRequested: (cb) => on<string>(CHANNELS.foldersRenameRequested, cb)
  },
  shortcut: {
    get: () => ipcRenderer.invoke(CHANNELS.shortcutGet),
    set: (accelerator) => ipcRenderer.invoke(CHANNELS.shortcutSet, accelerator)
  },
  settings: {
    openWindow: () => ipcRenderer.send(CHANNELS.settingsOpen),
    geminiKeyState: () => ipcRenderer.invoke(CHANNELS.settingsGeminiKeyState),
    setGeminiKey: (key) => ipcRenderer.invoke(CHANNELS.settingsSetGeminiKey, key),
    clearGeminiKey: () => ipcRenderer.invoke(CHANNELS.settingsClearGeminiKey),
    appearance: () => ipcRenderer.invoke(CHANNELS.settingsAppearance),
    setAppearance: (value) => ipcRenderer.invoke(CHANNELS.settingsSetAppearance, value),
    exportLibrary: () => ipcRenderer.invoke(CHANNELS.settingsExportLibrary),
    importLibrary: () => ipcRenderer.invoke(CHANNELS.settingsImportLibrary)
  },
  app: {
    takeNavigation: () => ipcRenderer.invoke(CHANNELS.appTakeNavigation),
    onNavigate: (cb) => on(CHANNELS.appNavigate, cb)
  }
}

contextBridge.exposeInMainWorld('api', api)
