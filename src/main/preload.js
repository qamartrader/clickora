'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('clickora', {
  run: (instruction) => ipcRenderer.invoke('run', instruction),
  cancel: () => ipcRenderer.invoke('run:cancel'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  getJournal: () => ipcRenderer.invoke('journal:get'),
  onEvent: (cb) => ipcRenderer.on('event', (_e, msg) => cb(msg)),
  onFocus: (cb) => ipcRenderer.on('focus-input', () => cb()),
});
