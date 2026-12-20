"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("brightdeskVideo", {
  onStart(callback) {
    if (typeof callback === "function")
      ipcRenderer.once("video:start", (_event, job) => callback(job));
  },
  frame: () => ipcRenderer.invoke("video:frame"),
  progress: (part) => ipcRenderer.send("video:progress", part),
  done: (data) => ipcRenderer.send("video:done", data),
  failed: (words) => ipcRenderer.send("video:failed", words),
});
