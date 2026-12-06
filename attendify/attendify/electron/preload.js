const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('attendifyDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  getConfig: () => ipcRenderer.invoke('attendify:get-config'),
  saveAndLaunch: (cfg) => ipcRenderer.invoke('attendify:save-and-launch', cfg),
});
