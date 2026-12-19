'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brightdeskAudience', {
  onInit(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('presentation:init', listener);
    return () => ipcRenderer.removeListener('presentation:init', listener);
  },
  onUpdate(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('presentation:update', listener);
    return () => ipcRenderer.removeListener('presentation:update', listener);
  },
  onAddress(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, address) => callback(address);
    ipcRenderer.on('presentation:address', listener);
    return () => ipcRenderer.removeListener('presentation:address', listener);
  },
  sendControl(control) {
    if (!control || typeof control !== 'object') return;
    ipcRenderer.send('presentation:control', control);
  },
  end() {
    ipcRenderer.send('presentation:end');
  }
});
