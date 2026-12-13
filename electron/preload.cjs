// Мост окна программы: то, чего нет у сайта в браузере
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fllDesktop', {
  chooseLDraw: () => ipcRenderer.invoke('choose-ldraw'),
  ldrawStatus: () => ipcRenderer.invoke('ldraw-status'),
  isFullScreen: () => ipcRenderer.invoke('is-fullscreen'),
  toggleFullScreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  // BrickLink Studio: открыть робота и получать его новые версии после сохранения
  openInStudio: (robot) => ipcRenderer.invoke('studio-open', robot),
  stopStudio: (id) => ipcRenderer.invoke('studio-stop', id),
  onStudioChanged: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('studio-changed', handler);
    return () => ipcRenderer.removeListener('studio-changed', handler);
  },
  onFullScreen: (cb) => {
    const handler = (_e, on) => cb(on);
    ipcRenderer.on('fullscreen', handler);
    return () => ipcRenderer.removeListener('fullscreen', handler);
  },
});
