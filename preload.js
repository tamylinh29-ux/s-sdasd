const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  open: () => ipcRenderer.invoke('open'),
  save: d => ipcRenderer.invoke('save', d),
  onFile: cb => ipcRenderer.on('file', (_, f) => cb(f))
});
