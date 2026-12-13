// Мост окна программы: то, чего нет у сайта в браузере
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fllDesktop', {
  chooseLDraw: () => ipcRenderer.invoke('choose-ldraw'),
  ldrawStatus: () => ipcRenderer.invoke('ldraw-status'),
  isFullScreen: () => ipcRenderer.invoke('is-fullscreen'),
  toggleFullScreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  onFullScreen: (cb) => {
    const handler = (_e, on) => cb(on);
    ipcRenderer.on('fullscreen', handler);
    return () => ipcRenderer.removeListener('fullscreen', handler);
  },
});
