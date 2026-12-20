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
  // What is drawn, where the laser is, and the subtitles.
  onPart(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('presentation:part', (_event, part) => callback(part));
  },
  sendControl(control) {
    if (!control || typeof control !== 'object') return;
    ipcRenderer.send('presentation:control', control);
  },
  // Asks to show the camera on this slide. Answers whether it may be opened.
  openCamera: () => ipcRenderer.invoke('camera:open'),
  end() {
    ipcRenderer.send('presentation:end');
  }
});
