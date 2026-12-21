// The only doorway between Hourmark's screens and the app: read the state, ask for an action.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("hm", {
  get: () => ipcRenderer.invoke("hm:get"),
  do: (name, ...args) => ipcRenderer.invoke("hm:do", String(name), ...args),
  onState: (cb) => { ipcRenderer.on("hm:state", (_e, s) => cb(s)); },
  onGo: (cb) => { ipcRenderer.on("hm:go", (_e, v) => cb(v)); },
  onShown: (cb) => { ipcRenderer.on("hm:shown", () => cb()); }
});
