const addressBar = document.getElementById("addressBar");

const addressForm = document.getElementById("addressForm");

const page = document.getElementById("page");

function applyStyles(styles) {
  for (const [property, value] of Object.entries(styles)) {
    document.documentElement.style.setProperty(property, value);
  }
}

async function openAppearance() {
  addressBar.value = "fleet://appearance";
  document.title = "Appearance - Carbonslate Fleet";

  page.innerHTML = `
        <div class="appearance-container">
            <h1>Appearance</h1>
            <p class="appearance-description">
                Personalize your Fleet experience.
            </p>

            <div class="appearance-tabs">
                <button id="visualTab" class="active">
                    Customize
                </button>

                <button id="advancedTab">
                    Advanced CSS
                </button>
            </div>

            <div id="visualPanel">
                <section class="appearance-section">
                    <h2>Window controls</h2>

                    <label class="setting-row">
                        Background color
                        <input type="color" id="titleBackground">
                    </label>

                    <label class="setting-row">
                        Symbol color
                        <input type="color" id="titleSymbol">
                    </label>

                    <label class="setting-row">
                        Title bar height

                        <div class="range-control">
                            <input type="range" id="titleHeight"
                                min="30" max="80">

                            <output id="titleHeightValue"></output>
                        </div>
                    </label>
                </section>

                <section class="appearance-section">
                    <h2>Toolbar</h2>

                    <label class="setting-row">
                        Background color
                        <input type="color" id="toolbarBackground">
                    </label>

                    <label class="setting-row">
                        Border color
                        <input type="color" id="toolbarBorder">
                    </label>
                </section>

                <section class="appearance-section">
                    <h2>Address bar</h2>

                    <label class="setting-row">
                        Background color
                        <input type="color" id="addressBackground">
                    </label>

                    <label class="setting-row">
                        Text color
                        <input type="color" id="addressText">
                    </label>

                    <label class="setting-row">
                        Corner radius

                        <div class="range-control">
                            <input type="range" id="addressRadius"
                                min="0" max="40">

                            <output id="addressRadiusValue"></output>
                        </div>
                    </label>
                </section>

                <section class="appearance-section">
                    <h2>Browser appearance</h2>

                    <label class="setting-row">
                        Background color
                        <input type="color" id="browserBackground">
                    </label>

                    <label class="setting-row">
                        Text color
                        <input type="color" id="browserText">
                    </label>

                    <label class="setting-row">
                        Accent color
                        <input type="color" id="accentColor">
                    </label>
                </section>
            </div>

            <div id="advancedPanel" hidden>
                <section class="appearance-section">
                    <h2>User stylesheet</h2>

                    <p>userDefinedStyles.css</p>

                    <textarea
                        id="stylesheetEditor"
                        spellcheck="false"
                    ></textarea>
                </section>
            </div>

            <div class="appearance-actions">
                <button id="saveAppearance">
                    Save changes
                </button>

                <button id="resetAppearance"
                    class="secondary-button">
                    Reset to defaults
                </button>
            </div>

            <p id="stylesheetStatus" role="status"></p>
        </div>
    `;

  const appearanceContainer = page.querySelector(".appearance-container");

  const $ = (id) => appearanceContainer.querySelector(`#${id}`);

  const editor = $("stylesheetEditor");
  const status = $("stylesheetStatus");
  const saveButton = $("saveAppearance");
  const resetButton = $("resetAppearance");

  let mode = "visual";
  let dirty = false;
  let busy = false;

  const fields = {
    titleBackground: ["titleBar", "background"],
    titleSymbol: ["titleBar", "symbolColor"],
    titleHeight: ["titleBar", "height"],

    toolbarBackground: ["toolbar", "background"],
    toolbarBorder: ["toolbar", "borderColor"],

    addressBackground: ["addressBar", "background"],
    addressText: ["addressBar", "color"],
    addressRadius: ["addressBar", "borderRadius"],

    browserBackground: ["appearance", "background"],
    browserText: ["appearance", "color"],
    accentColor: ["appearance", "accentColor"],
  };

  function setStatus(message, type = "") {
    status.textContent = message;
    status.className = type;
  }

  function updateRangeLabels() {
    $("titleHeightValue").textContent = $("titleHeight").value + "px";

    $("addressRadiusValue").textContent = $("addressRadius").value + "px";
  }

  function populateControls(config) {
    for (const [id, keys] of Object.entries(fields)) {
      const [section, property] = keys;

      $(id).value = config[section][property];
    }

    updateRangeLabels();
  }

  function generateStylesheet() {
    return `/* Carbonslate Fleet User Stylesheet */

TitleBar {
    background: ${$("titleBackground").value};
    symbol-color: ${$("titleSymbol").value};
    height: ${$("titleHeight").value}px;
}

Toolbar {
    background: ${$("toolbarBackground").value};
    border-color: ${$("toolbarBorder").value};
}

AddressBar {
    background: ${$("addressBackground").value};
    color: ${$("addressText").value};
    border-radius: ${$("addressRadius").value}px;
}

Appearance {
    background: ${$("browserBackground").value};
    color: ${$("browserText").value};
    accent-color: ${$("accentColor").value};
}
`;
  }

  function markDirty() {
    dirty = true;
    setStatus("Unsaved changes.");
  }

  function setBusy(value) {
    busy = value;

    saveButton.disabled = value;
    resetButton.disabled = value;
    editor.disabled = value;

    $("visualTab").disabled = value;
    $("advancedTab").disabled = value;

    for (const id of Object.keys(fields)) {
      $(id).disabled = value;
    }
  }

  async function reloadSettings() {
    const [source, config] = await Promise.all([
      window.fleet.stylesheet.read(),
      window.fleet.stylesheet.config(),
    ]);

    editor.value = source;
    populateControls(config);

    dirty = false;
  }

  async function switchMode(nextMode) {
    if (busy || nextMode === mode) return;

    if (mode === "advanced" && dirty) {
      setStatus("Save your CSS changes before switching modes.", "error");

      return;
    }

    if (mode === "visual" && dirty) {
      editor.value = generateStylesheet();
    }

    mode = nextMode;

    $("visualPanel").hidden = mode !== "visual";
    $("advancedPanel").hidden = mode !== "advanced";

    $("visualTab").classList.toggle("active", mode === "visual");

    $("advancedTab").classList.toggle("active", mode === "advanced");
  }

  async function saveSettings() {
    if (busy) return;

    setBusy(true);
    setStatus("Saving changes...");

    try {
      const source = mode === "visual" ? generateStylesheet() : editor.value;

      const styles = await window.fleet.stylesheet.save(source);

      applyStyles(styles);

      await reloadSettings();

      setStatus("Appearance saved.", "success");
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  $("visualTab").addEventListener("click", () => {
    switchMode("visual");
  });

  $("advancedTab").addEventListener("click", () => {
    switchMode("advanced");
  });

  for (const id of Object.keys(fields)) {
    $(id).addEventListener("input", () => {
      updateRangeLabels();
      markDirty();
    });
  }

  editor.addEventListener("input", markDirty);

  editor.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveSettings();
    }

    if (event.key === "Tab") {
      event.preventDefault();

      editor.setRangeText(
        "    ",
        editor.selectionStart,
        editor.selectionEnd,
        "end",
      );

      markDirty();
    }
  });

  saveButton.addEventListener("click", saveSettings);

  resetButton.addEventListener("click", async () => {
    if (busy) return;

    if (!confirm("Reset all appearance settings?")) {
      return;
    }

    setBusy(true);

    try {
      const result = await window.fleet.stylesheet.reset();

      applyStyles(result.css);

      await reloadSettings();

      setStatus("Default appearance restored.", "success");
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  });

  setBusy(true);

  try {
    await reloadSettings();
    setBusy(false);
  } catch (error) {
    setStatus(error.message, "error");

    resetButton.disabled = false;
    busy = false;
  }
}
async function newTab() {
  addressBar.value = "fleet://newtab";
  document.title = "New Tab - Carbonslate Fleet";

  page.innerHTML = `
    <div class="fleet-newtab">

      <div class="fleet-brand">
        <h1>Carbonslate Fleet</h1>
        <p>Your window to the web.</p>
      </div>

      <form id="newTabSearch" class="fleet-search">
        <i class="fa-solid fa-magnifying-glass"></i>

        <input
          id="searchBox"
          type="text"
          placeholder="Search Google or enter a URL"
          autocomplete="off"
          spellcheck="false"
        />
      </form>

      <div class="fleet-shortcuts">

        <button id="appearanceShortcut">
          <i class="fa-solid fa-palette"></i>
          <span>Appearance</span>
        </button>

        <button id="versionShortcut">
          <i class="fa-solid fa-circle-info"></i>
          <span>About Fleet</span>
        </button>

      </div>

      <section class="fleet-guide">
        <h2>Getting started</h2>

        <p>Make yourself at home in Fleet.</p>

        <div class="guide-item">
          <i class="fa-solid fa-magnifying-glass"></i>

          <div>
            <strong>Explore the web</strong>
            <p>
              Search with Google or enter a website address
              directly into the address bar.
            </p>
          </div>
        </div>

        <div class="guide-item">
          <i class="fa-solid fa-window-restore"></i>

          <div>
            <strong>Browse with tabs</strong>
            <p>
              Open multiple websites and switch between
              them without reloading your pages.
            </p>
          </div>
        </div>

        <div class="guide-item">
          <i class="fa-solid fa-palette"></i>

          <div>
            <strong>Make Fleet yours</strong>
            <p>
              Visit fleet://appearance to customize your
              browser's colors and interface.
            </p>
          </div>
        </div>

        <div class="guide-item">
          <i class="fa-solid fa-circle-info"></i>

          <div>
            <strong>Stay up to date</strong>
            <p>
              Visit fleet://version to view browser
              information and check for updates.
            </p>
          </div>
        </div>

      </section>

      <footer class="fleet-footer">
        Carbonslate Fleet
        <span>·</span>
        Powered by Chromium
      </footer>

    </div>
  `;

  const searchForm = page.querySelector("#newTabSearch");
  const searchBox = page.querySelector("#searchBox");

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    navigate(searchBox.value);
  });

  page.querySelector("#appearanceShortcut").addEventListener("click", () => {
    navigate("fleet://appearance");
  });

  page.querySelector("#versionShortcut").addEventListener("click", () => {
    navigate("fleet://version");
  });
}

async function openVersion() {
  addressBar.value = "fleet://version";
  document.title = "About Fleet - Carbonslate Fleet";

  page.innerHTML = `
    <div class="fleet-version">

      <div class="version-header">
        <div>
          <h1>Carbonslate Fleet</h1>
          <p id="versionSubtitle">Loading information...</p>
        </div>
      </div>

      <section class="version-section">
        <h2>Browser updates</h2>

        <div id="updateStatus" role="status">
          Check for the latest version of Fleet.
        </div>

        <div class="update-actions">
          <button id="checkUpdate">
            <i class="fa-solid fa-rotate"></i>
            Check for updates
          </button>

          <button id="downloadUpdate" hidden>
            Download update
          </button>

          <button id="installUpdate" hidden>
            Restart and update
          </button>
        </div>

        <progress
          id="updateProgress"
          max="100"
          value="0"
          hidden
        ></progress>

      </section>

      <section class="version-section">
        <h2>Browser information</h2>
        <div id="versionInformation"></div>
      </section>

      <section class="version-section">
        <h2>About Carbonslate Fleet</h2>

        <p>
          Carbonslate Fleet is a desktop web browser
          developed by Carbonslate and powered by
          the Chromium engine.
        </p>

        <p>
          Fleet uses open-source software including
          Electron, Chromium, Node.js and V8.
        </p>
      </section>

      <footer class="fleet-footer">
        Copyright Carbonslate.
      </footer>

    </div>
  `;

  const container = page.querySelector(".fleet-version");

  try {
    const info = await window.fleet.version.get();

    container.querySelector("#versionSubtitle").textContent =
      `Version ${info.version} (${info.architecture})`;

    const fields = {
      Application: info.name,
      Version: info.version,
      Chromium: info.chromium,
      Electron: info.electron,
      "Node.js": info.node,
      V8: info.v8,
      Architecture: info.architecture,
      Platform: info.platform,
      "Operating system": info.osVersion,
      "Build type": info.packaged ? "Packaged" : "Development",
      "Executable path": info.executable,
      "Profile path": info.profile,
    };

    const information = container.querySelector("#versionInformation");

    for (const [label, value] of Object.entries(fields)) {
      const row = document.createElement("div");
      row.className = "version-row";

      const name = document.createElement("span");
      name.className = "version-label";
      name.textContent = label;

      const content = document.createElement("span");
      content.className = "version-value";
      content.textContent = value;

      row.append(name, content);
      information.appendChild(row);
    }

    await bindUpdateControls(container);
  } catch (error) {
    container.querySelector("#versionSubtitle").textContent = error.message;
  }
}

const tabStrip = document.getElementById("tabStrip");
const newTabButton = document.getElementById("newTabButton");

const backButton = document.getElementById("backButton");
const forwardButton = document.getElementById("forwardButton");
const reloadButton = document.getElementById("reloadButton");
const reloadIcon = document.getElementById("reloadIcon");
const homeButton = document.getElementById("homeButton");

let activeTabId = null;
let displayedPage = null;
let lastAddress = null;
let tabState = null;

let browserState = {
  canGoBack: false,
  canGoForward: false,
  isLoading: false,
  isExternal: false,
};

function handleNavigationError(error) {
  console.error("[Fleet]", error);
}

function updateNavigationControls(state) {
  browserState = state;

  backButton.disabled = !state.canGoBack;
  forwardButton.disabled = !state.canGoForward;

  reloadIcon.innerHTML = state.isLoading
    ? '<i class="fa-solid fa-xmark"></i>'
    : '<i class="fa-solid fa-rotate-right"></i>';

  reloadButton.title = state.isLoading ? "Stop loading" : "Reload";

  reloadButton.setAttribute("aria-label", reloadButton.title);
}

// Tab strip

function renderTabs(state) {
  tabStrip.replaceChildren();

  for (const tab of state.tabs) {
    const element = document.createElement("div");

    element.className = "browser-tab";

    if (tab.id === state.activeTabId) {
      element.classList.add("active");
    }

    const select = document.createElement("button");

    select.className = "tab-select";
    select.title = tab.title;

    const icon = document.createElement("span");

    icon.className = "tab-icon";

    icon.innerHTML = tab.isLoading
      ? '<i class="fa-solid fa-spinner fa-spin"></i>'
      : '<i class="fa-solid fa-globe"></i>';

    const title = document.createElement("span");

    title.className = "tab-title";
    title.textContent = tab.title || "New Tab";

    select.append(icon, title);

    select.addEventListener("click", () => {
      window.fleet.tabs.activate(tab.id).catch(handleNavigationError);
    });

    const close = document.createElement("button");

    close.className = "tab-close";
    close.title = "Close tab";
    close.setAttribute("aria-label", "Close tab");

    close.innerHTML = '<i class="fa-solid fa-xmark"></i>';

    close.addEventListener("click", () => {
      window.fleet.tabs.close(tab.id).catch(handleNavigationError);
    });

    element.append(select, close);

    tabStrip.appendChild(element);
  }
}

// Internal page rendering

async function renderActivePage(tab) {
  const pageKey =
    tab.type === "external"
      ? `${tab.id}:external`
      : `${tab.id}:${tab.type}:${tab.url}`;

  if (displayedPage === pageKey) return;

  displayedPage = pageKey;

  page.replaceChildren();

  if (tab.type === "external") {
    return;
  }

  if (tab.type === "error") {
    const heading = document.createElement("h2");

    heading.textContent = "Unable to load page";

    const message = document.createElement("p");

    message.textContent = tab.error || "Navigation failed.";

    const retry = document.createElement("button");

    retry.textContent = "Try again";

    retry.addEventListener("click", () => {
      navigate(tab.url);
    });

    page.append(heading, message, retry);

    return;
  }

  switch (tab.url) {
    case "fleet://newtab":
      await newTab();
      break;

    case "fleet://appearance":
      await openAppearance();
      break;

    case "fleet://version":
      await openVersion();
      break;

    default:
      page.innerHTML = "<h1>:(</h1><br><p>Requested resource not found</p>";
  }
}

async function applyTabState(state) {
  const previousTabId = activeTabId;

  tabState = state;
  activeTabId = state.activeTabId;

  renderTabs(state);

  updateNavigationControls(state.navigation);

  const tab = state.tabs.find((item) => item.id === activeTabId);

  if (!tab) return;

  if (previousTabId !== activeTabId || lastAddress !== tab.url) {
    addressBar.value = tab.url;
    lastAddress = tab.url;
  }

  document.title = `${tab.title} - Carbonslate Fleet`;

  await renderActivePage(tab);
}

// Navigation

async function navigate(address) {
  const input = address.trim();

  if (!input || activeTabId === null) return;

  try {
    await window.fleet.browser.navigate(input, activeTabId);
  } catch (error) {
    handleNavigationError(error);
  }
}

addressForm.addEventListener("submit", (event) => {
  event.preventDefault();

  navigate(addressBar.value);
});

addressBar.addEventListener("focus", () => {
  addressBar.select();
});

// Toolbar controls

backButton.addEventListener("click", () => {
  window.fleet.browser.back().catch(handleNavigationError);
});

forwardButton.addEventListener("click", () => {
  window.fleet.browser.forward().catch(handleNavigationError);
});

reloadButton.addEventListener("click", () => {
  if (browserState.isLoading) {
    window.fleet.browser.stop().catch(handleNavigationError);
  } else if (browserState.isExternal) {
    window.fleet.browser.reload().catch(handleNavigationError);
  } else {
    const tab = tabState?.tabs.find((item) => item.id === activeTabId);

    if (tab) {
      displayedPage = null;

      navigate(tab.url);
    }
  }
});

homeButton.addEventListener("click", () => {
  navigate("fleet://newtab");
});

newTabButton.addEventListener("click", () => {
  window.fleet.tabs.create().catch(handleNavigationError);
});

// Browser layout

function updateBrowserBounds() {
  const top = page.getBoundingClientRect().top;

  window.fleet.browser.setBounds(top).catch(handleNavigationError);
}

const browserLayoutObserver = new ResizeObserver(updateBrowserBounds);

browserLayoutObserver.observe(document.getElementById("titlebar"));

browserLayoutObserver.observe(document.getElementById("toolbar"));

window.addEventListener("resize", updateBrowserBounds);

// Keyboard shortcuts

window.addEventListener("keydown", (event) => {
  if (!event.ctrlKey) return;

  const key = event.key.toLowerCase();

  if (key === "t") {
    event.preventDefault();

    window.fleet.tabs.create().catch(handleNavigationError);
  }

  if (key === "w" && activeTabId !== null) {
    event.preventDefault();

    window.fleet.tabs.close(activeTabId).catch(handleNavigationError);
  }

  if (key === "l") {
    event.preventDefault();

    addressBar.focus();
    addressBar.select();
  }

  if (key === "r") {
    event.preventDefault();

    reloadButton.click();
  }

  if (key === "tab" && tabState) {
    event.preventDefault();

    const ids = tabState.tabs.map((tab) => tab.id);

    const index = ids.indexOf(activeTabId);

    const direction = event.shiftKey ? -1 : 1;

    const next = (index + direction + ids.length) % ids.length;

    window.fleet.tabs.activate(ids[next]).catch(handleNavigationError);
  }
});

// Initialization

window.fleet.tabs.onChanged((state) => {
  applyTabState(state).catch(handleNavigationError);
});

async function initializeFleet() {
  try {
    const styles = await window.fleet.stylesheet.get();

    applyStyles(styles);

    await window.fleet.browser.setBounds(page.getBoundingClientRect().top);

    const state = await window.fleet.tabs.get();

    await applyTabState(state);
  } catch (error) {
    console.error("[Fleet]", error);

    page.textContent = error.message;
  }
}
let activeUpdateContainer = null;

function renderUpdateState(container, state) {
  if (!container || !container.isConnected) return;

  container.querySelector("#updateStatus").textContent = state.message;

  container.querySelector("#checkUpdate").disabled = [
    "checking",
    "downloading",
    "downloaded",
  ].includes(state.status);

  container.querySelector("#downloadUpdate").hidden =
    state.status !== "available";

  container.querySelector("#installUpdate").hidden =
    state.status !== "downloaded";

  const progress = container.querySelector("#updateProgress");

  progress.hidden = state.status !== "downloading";
  progress.value = state.progress || 0;
}

if (typeof window.fleet?.updater?.onState === "function") {
  window.fleet.updater.onState((state) => {
    renderUpdateState(activeUpdateContainer, state);
  });
}

initializeFleet();
