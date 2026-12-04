const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  const listener = (event, value) => callback(value);

  ipcRenderer.on(channel, listener);

  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld("fleet", {
  stylesheet: {
    read: () => ipcRenderer.invoke("stylesheet:read"),

    get: () => ipcRenderer.invoke("stylesheet:get"),

    config: () => ipcRenderer.invoke("stylesheet:config"),

    save: (source) => ipcRenderer.invoke("stylesheet:save", source),

    reset: () => ipcRenderer.invoke("stylesheet:reset"),
  },

  tabs: {
    create: () => ipcRenderer.invoke("tabs:create"),

    activate: (id) => ipcRenderer.invoke("tabs:activate", id),

    close: (id) => ipcRenderer.invoke("tabs:close", id),

    get: () => ipcRenderer.invoke("tabs:get"),

    onChanged: (callback) => subscribe("tabs:changed", callback),
  },

  browser: {
    navigate: (input, tabId) =>
      ipcRenderer.invoke("browser:navigate", input, tabId),

    setBounds: (top) => ipcRenderer.invoke("browser:bounds", top),

    hide: () => ipcRenderer.invoke("browser:hide"),

    back: () => ipcRenderer.invoke("browser:back"),

    forward: () => ipcRenderer.invoke("browser:forward"),

    reload: () => ipcRenderer.invoke("browser:reload"),

    stop: () => ipcRenderer.invoke("browser:stop"),

    getState: () => ipcRenderer.invoke("browser:get-state"),

    onNavigationState: (callback) =>
      subscribe("browser:navigation-state", callback),
  },
  version: {
    get: () => ipcRenderer.invoke("fleet:version"),
  },
});
