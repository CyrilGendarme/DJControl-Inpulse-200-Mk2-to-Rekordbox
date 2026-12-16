const { contextBridge, ipcRenderer } = require("electron");

const listen = (channel) => (cb) => {
  const h = (_e, v) => cb(v);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld("popuri", {
  isDesktop: true,
  platform: process.platform,
  openExternal: (url) => ipcRenderer.send("open-external", String(url)),
});

contextBridge.exposeInMainWorld("rekordjog", {
  getSnapshot: () => ipcRenderer.invoke("rj:snapshot"),
  getSettings: () => ipcRenderer.invoke("rj:settings"),
  setSettings: (s) => ipcRenderer.invoke("rj:set-settings", s),
  onSnapshot: listen("rj:snapshot"),
  onMonitor: listen("rj:monitor"),
  inject: (messages) => ipcRenderer.send("rj:inject", messages),
  setBridge: (on) => ipcRenderer.send("rj:bridge", !!on),
  prepareRekordbox: () => ipcRenderer.send("rj:prepare"),
  cancelPrepare: () => ipcRenderer.send("rj:cancel-prepare"),
  rescanPorts: () => ipcRenderer.send("rj:rescan"),
  showMappingFile: () => ipcRenderer.send("rj:show-mapping"),
  pickRekordboxExe: () => ipcRenderer.invoke("rj:pick-exe"),
});
