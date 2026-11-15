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
    setDone: (itemId, done) => ipcRenderer.invoke(CHANNELS.plansSetDone, itemId, done)
  },
  shortcut: {
    get: () => ipcRenderer.invoke(CHANNELS.shortcutGet),
    set: (accelerator) => ipcRenderer.invoke(CHANNELS.shortcutSet, accelerator)
  }
}

contextBridge.exposeInMainWorld('api', api)
