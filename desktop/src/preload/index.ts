import { contextBridge, ipcRenderer } from 'electron'
import type { DeskApi, MediaAction, UpdateStatus, WindowState } from '../shared/ipc'

const api: DeskApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  getToken: () => ipcRenderer.invoke('config:token'),
  setConnection: (serverUrl, token) => ipcRenderer.invoke('config:setConnection', serverUrl, token),
  setServerId: (id) => ipcRenderer.invoke('config:setServerId', id),
  discoverServers: () => ipcRenderer.invoke('discover:servers'),
  clearToken: () => ipcRenderer.invoke('config:clearToken'),
  deleteAllData: () => ipcRenderer.invoke('config:deleteAll'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  mediaKeyStatus: () => ipcRenderer.invoke('media:keyStatus'),
  probeServer: (serverUrl) => ipcRenderer.invoke('net:probe', serverUrl),
  serverVersion: (serverUrl) => ipcRenderer.invoke('net:serverVersion', serverUrl),
  resolveServer: (serverUrl) => ipcRenderer.invoke('net:resolve', serverUrl),
  openLocalNetworkSettings: () => ipcRenderer.invoke('os:openLocalNetworkSettings'),

  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggleMaximize'),
  close: () => ipcRenderer.send('win:close'),
  setMini: (mini) => ipcRenderer.send('win:setMini', mini),
  setPinned: (pinned) => ipcRenderer.send('win:setPinned', pinned),
  getWindowState: () => ipcRenderer.invoke('win:state'),
  reportNowPlaying: (info) => ipcRenderer.send('nowplaying', info),

  onWindowState: (cb) => {
    const h = (_e: Electron.IpcRendererEvent, s: WindowState): void => cb(s)
    ipcRenderer.on('win:state', h)
    return () => ipcRenderer.removeListener('win:state', h)
  },
  onMediaAction: (cb) => {
    const h = (_e: Electron.IpcRendererEvent, a: MediaAction): void => cb(a)
    ipcRenderer.on('media:action', h)
    return () => ipcRenderer.removeListener('media:action', h)
  },
  getUpdateStatus: () => ipcRenderer.invoke('update:status'),
  checkForUpdate: () => ipcRenderer.invoke('update:check'),
  skipUpdate: (version) => ipcRenderer.invoke('update:skip', version),
  onUpdateStatus: (cb) => {
    const h = (_e: Electron.IpcRendererEvent, s: UpdateStatus): void => cb(s)
    ipcRenderer.on('update:status', h)
    return () => ipcRenderer.removeListener('update:status', h)
  }
}

contextBridge.exposeInMainWorld('desk', api)
