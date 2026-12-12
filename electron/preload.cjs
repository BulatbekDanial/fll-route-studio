// Мост окна программы: то, чего нет у сайта в браузере
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fllDesktop', {
  chooseLDraw: () => ipcRenderer.invoke('choose-ldraw'),
  ldrawStatus: () => ipcRenderer.invoke('ldraw-status'),
});
