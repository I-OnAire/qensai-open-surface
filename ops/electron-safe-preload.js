/**
 * Hardened Electron Preload Bridge Pattern
 *
 * Exposes a minimal, strictly allowlisted IPC surface via `contextBridge`
 * while keeping `contextIsolation: true`, `nodeIntegration: false`, and
 * `sandbox: true` on the renderer BrowserWindow.
 *
 * Never exposes `ipcRenderer` directly to renderer scripts.
 */

const { contextBridge, ipcRenderer } = require('electron')

const ALLOWED_INVOKE_CHANNELS = new Set([
  'app:get-version',
  'service:health-check',
  'service:list-processes',
])

const ALLOWED_EVENT_CHANNELS = new Set([
  'service:status-changed',
])

contextBridge.exposeInMainWorld('qensaiDesktop', {
  invoke(channel, payload) {
    if (!ALLOWED_INVOKE_CHANNELS.has(channel)) {
      return Promise.reject(new Error(`Blocked IPC invoke channel: ${channel}`))
    }
    return ipcRenderer.invoke(channel, payload)
  },

  on(channel, listener) {
    if (!ALLOWED_EVENT_CHANNELS.has(channel) || typeof listener !== 'function') {
      return () => {}
    }
    const wrapped = (_event, data) => listener(data)
    ipcRenderer.on(channel, wrapped)
    return () => ipcRenderer.removeListener(channel, wrapped)
  },
})
