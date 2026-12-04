const { app, BrowserWindow, WebContentsView, ipcMain } = require("electron");

const path = require("node:path");
const { pathToFileURL } = require("node:url");
const stylesheet = require("./stylesheet");

app.setName("Carbonslate Fleet");

let mainWindow = null;
let currentTheme = null;
const tabs = new Map();

let activeTabId = null;
let nextTabId = 1;
let browserTop = 93;

const MAIN_PAGE = path.join(__dirname, "AppUtilMainWindow.html");

// IPC authorization

function authorize(event) {
  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== mainWindow.webContents.mainFrame ||
    event.senderFrame.url !== pathToFileURL(MAIN_PAGE).href
  ) {
    throw new Error("Unauthorized Fleet request.");
  }
}

// URL resolution

function resolveAddress(input) {
  if (typeof input !== "string") {
    throw new Error("Invalid address.");
  }

  const value = input.trim();

  if (!value) return null;

  if (/^fleet:\/\//i.test(value)) {
    return {
      type: "internal",
      url: value.toLowerCase().replace(/\/+$/, ""),
    };
  }

  if (/^https?:\/\//i.test(value)) {
    return {
      type: "external",
      url: new URL(value).href,
    };
  }

  const isDomain =
    /^(localhost|\d{1,3}(?:\.\d{1,3}){3}|(?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?(?:[/?#]\S*)?$/i.test(
      value,
    );

  if (isDomain) {
    const isLocal = /^(localhost|\d{1,3}(?:\.\d{1,3}){3})(?=[:/?#]|$)/i.test(
      value,
    );

    return {
      type: "external",
      url: new URL((isLocal ? "http://" : "https://") + value).href,
    };
  }

  return {
    type: "external",
    url: "https://www.google.com/search?q=" + encodeURIComponent(value),
  };
}

// Tab management

function getActiveTab() {
  return tabs.get(activeTabId) || null;
}

function getNavigationState() {
  const tab = getActiveTab();

  if (!tab || tab.type !== "external") {
    return {
      canGoBack: false,
      canGoForward: false,
      isLoading: false,
      isExternal: false,
    };
  }

  const contents = tab.view.webContents;

  return {
    canGoBack: contents.navigationHistory.canGoBack(),
    canGoForward: contents.navigationHistory.canGoForward(),
    isLoading: contents.isLoading(),
    isExternal: true,
  };
}

function getTabState() {
  return {
    activeTabId,

    tabs: Array.from(tabs.values()).map((tab) => ({
      id: tab.id,
      title: tab.title,
      url: tab.url,
      type: tab.type,
      error: tab.error,
      isLoading: tab.type === "external" && tab.view.webContents.isLoading(),
    })),

    navigation: getNavigationState(),
  };
}

function sendTabState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  mainWindow.webContents.send("tabs:changed", getTabState());

  mainWindow.webContents.send("browser:navigation-state", getNavigationState());
}

function resizeBrowserViews() {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const [width, height] = mainWindow.getContentSize();

  const top = Math.min(height, Math.max(0, browserTop));

  for (const tab of tabs.values()) {
    tab.view.setBounds({
      x: 0,
      y: top,
      width,
      height: Math.max(0, height - top),
    });
  }
}

function updateTabVisibility() {
  for (const tab of tabs.values()) {
    tab.view.setVisible(tab.id === activeTabId && tab.type === "external");
  }

  resizeBrowserViews();
}

function activateTab(id) {
  const tab = tabs.get(id);

  if (!tab) {
    throw new Error("Tab not found.");
  }

  activeTabId = id;

  // Do not reload or stop any WebContentsView.
  updateTabVisibility();

  mainWindow.setTitle(`${tab.title} - Carbonslate Fleet`);

  sendTabState();

  return getTabState();
}

function createTab() {
  const id = nextTabId++;

  const view = new WebContentsView({
    webPreferences: {
      partition: "persist:fleet-browser",
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      javascript: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    },
  });

  const tab = {
    id,
    view,
    title: "New Tab",
    url: "fleet://newtab",
    type: "internal",
    error: null,
    navigationId: 0,
  };

  tabs.set(id, tab);

  view.setVisible(false);

  mainWindow.contentView.addChildView(view);

  const contents = view.webContents;

  contents.on("did-start-loading", sendTabState);
  contents.on("did-stop-loading", sendTabState);

  contents.on("did-navigate", (event, url) => {
    if (tab.type !== "external") return;

    tab.url = url;
    tab.error = null;

    sendTabState();
  });

  contents.on("did-navigate-in-page", (event, url, isMainFrame) => {
    if (!isMainFrame || tab.type !== "external") return;

    tab.url = url;

    sendTabState();
  });

  contents.on("page-title-updated", (event, title) => {
    if (tab.type !== "external") return;

    tab.title = title || tab.url;

    if (activeTabId === tab.id) {
      mainWindow.setTitle(`${tab.title} - Carbonslate Fleet`);
    }

    sendTabState();
  });

  contents.on("did-fail-load", (event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;

    console.error(`[Fleet Tab ${id}]`, description, url);

    sendTabState();
  });

  function restrictNavigation(event, url) {
    const destination = typeof url === "string" ? url : event.url;

    if (!/^https?:\/\//i.test(destination || "")) {
      event.preventDefault();
    }
  }

  contents.on("will-navigate", restrictNavigation);
  contents.on("will-redirect", restrictNavigation);

  contents.setWindowOpenHandler(() => {
    return { action: "deny" };
  });

  return activateTab(id);
}

function closeTab(id) {
  const tab = tabs.get(id);

  if (!tab) return getTabState();

  const ids = Array.from(tabs.keys());
  const index = ids.indexOf(id);

  tab.navigationId++;

  tabs.delete(id);

  mainWindow.contentView.removeChildView(tab.view);

  if (!tab.view.webContents.isDestroyed()) {
    tab.view.webContents.close();
  }

  if (tabs.size === 0) {
    activeTabId = null;

    return createTab();
  }

  if (activeTabId === id) {
    const nextId = ids[index + 1] || ids[index - 1];

    return activateTab(nextId);
  }

  sendTabState();

  return getTabState();
}

// Navigation

async function navigateTab(tab, input) {
  const destination = resolveAddress(input);

  if (!destination) return getTabState();

  const navigationId = ++tab.navigationId;

  tab.url = destination.url;
  tab.type = destination.type;
  tab.error = null;

  if (destination.type === "internal") {
    tab.view.webContents.stop();

    switch (destination.url) {
      case "fleet://newtab":
        tab.title = "New Tab";
        break;

      case "fleet://appearance":
        tab.title = "Appearance";
        break;

      case "fleet://version":
        tab.title = "Browser Version";
        break;

      default:
        tab.title = "Page not found";
    }

    updateTabVisibility();
    sendTabState();

    return getTabState();
  }

  tab.title = destination.url;

  updateTabVisibility();
  sendTabState();

  try {
    await tab.view.webContents.loadURL(destination.url);
  } catch (error) {
    if (!tabs.has(tab.id) || navigationId !== tab.navigationId) {
      return getTabState();
    }

    if (error.code !== "ERR_ABORTED" && error.errno !== -3) {
      tab.type = "error";
      tab.title = "Unable to load page";
      tab.error = error.message;
    }
  }

  updateTabVisibility();
  sendTabState();

  return getTabState();
}

// Main window

async function createWindow() {
  try {
    currentTheme = stylesheet.load();
  } catch (error) {
    console.error("[Stylesheet]", error.message);

    currentTheme = stylesheet.getDefault();
  }

  browserTop = currentTheme.titleBar.height + 53;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,

    title: "Carbonslate Fleet",

    titleBarStyle: "hidden",
    titleBarOverlay: currentTheme.titleBar,

    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.removeMenu();

  mainWindow.webContents.setWindowOpenHandler(() => ({
    action: "deny",
  }));

  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());

  mainWindow.on("resize", resizeBrowserViews);

  mainWindow.on("closed", () => {
    const remainingTabs = Array.from(tabs.values());

    tabs.clear();

    activeTabId = null;
    mainWindow = null;

    for (const tab of remainingTabs) {
      tab.navigationId++;

      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    }
  });

  createTab();

  await mainWindow.loadFile(MAIN_PAGE);

  mainWindow.maximize();
}

// Tab IPC

ipcMain.handle("tabs:create", (event) => {
  authorize(event);

  return createTab();
});

ipcMain.handle("tabs:activate", (event, id) => {
  authorize(event);

  return activateTab(id);
});

ipcMain.handle("tabs:close", (event, id) => {
  authorize(event);

  return closeTab(id);
});

ipcMain.handle("tabs:get", (event) => {
  authorize(event);

  return getTabState();
});

// Navigation controls

ipcMain.handle("browser:back", (event) => {
  authorize(event);

  const tab = getActiveTab();

  if (!tab || tab.type !== "external") return;

  const history = tab.view.webContents.navigationHistory;

  if (history.canGoBack()) {
    history.goBack();
  }
});

ipcMain.handle("browser:forward", (event) => {
  authorize(event);

  const tab = getActiveTab();

  if (!tab || tab.type !== "external") return;

  const history = tab.view.webContents.navigationHistory;

  if (history.canGoForward()) {
    history.goForward();
  }
});

ipcMain.handle("browser:reload", (event) => {
  authorize(event);

  const tab = getActiveTab();

  if (!tab) return;

  if (tab.type === "external") {
    tab.view.webContents.reload();
  } else if (tab.type === "error") {
    return navigateTab(tab, tab.url);
  } else {
    sendTabState();
  }
});

ipcMain.handle("browser:stop", (event) => {
  authorize(event);

  const tab = getActiveTab();

  if (!tab || tab.type !== "external") return;

  tab.view.webContents.stop();

  sendTabState();
});

ipcMain.handle("browser:get-state", (event) => {
  authorize(event);

  return getNavigationState();
});
// Stylesheet IPC

ipcMain.handle("stylesheet:read", (event) => {
  authorize(event);

  return stylesheet.read();
});

ipcMain.handle("stylesheet:get", (event) => {
  authorize(event);

  return currentTheme.css;
});

ipcMain.handle("stylesheet:config", (event) => {
  authorize(event);

  return stylesheet.parse(stylesheet.read());
});

ipcMain.handle("stylesheet:save", (event, source) => {
  authorize(event);

  const theme = stylesheet.save(source);

  mainWindow.setTitleBarOverlay(theme.titleBar);

  currentTheme = theme;

  return theme.css;
});

ipcMain.handle("stylesheet:reset", (event) => {
  authorize(event);

  const source = stylesheet.getDefaultSource();
  const theme = stylesheet.save(source);

  mainWindow.setTitleBarOverlay(theme.titleBar);

  currentTheme = theme;

  return {
    source,
    css: theme.css,
  };
});

// Browser IPC

ipcMain.handle("browser:navigate", (event, input, tabId) => {
  authorize(event);

  const tab = tabs.get(tabId ?? activeTabId);

  if (!tab) {
    throw new Error("Tab not found.");
  }

  return navigateTab(tab, input);
});

ipcMain.handle("browser:bounds", (event, top) => {
  authorize(event);

  if (typeof top !== "number" || !Number.isFinite(top)) {
    throw new Error("Invalid browser bounds.");
  }

  browserTop = Math.max(0, Math.round(top));

  resizeBrowserViews();
});

ipcMain.handle("browser:hide", (event) => {
  authorize(event);

  const tab = getActiveTab();

  if (tab) {
    return navigateTab(tab, "fleet://newtab");
  }
});
ipcMain.handle("fleet:version", (event) => {
  authorize(event);

  return {
    name: app.getName(),
    version: app.getVersion(),
    chromium: process.versions.chrome,
    electron: process.versions.electron,
    node: process.versions.node,
    v8: process.versions.v8,
    architecture: process.arch,
    platform: process.platform,
    osVersion: process.getSystemVersion(),
    executable: app.getPath("exe"),
    profile: app.getPath("userData"),
    packaged: app.isPackaged,
  };
});

// Application lifecycle

app
  .whenReady()
  .then(createWindow)
  .catch((error) => {
    console.error("[FATAL] Fleet startup failed:", error);

    app.exit(1);
  });

app.on("window-all-closed", () => {
  app.quit();
});
