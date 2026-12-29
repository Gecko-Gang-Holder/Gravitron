const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const frameWrapper = document.getElementById("sj-frame-wrapper");
const frameHost = document.getElementById("sj-frame-host");
const frameUrl = document.getElementById("sj-frame-url");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");
const topForm = document.getElementById("sj-top-form");
const tabList = document.getElementById("tab-list");
const newTabButton = document.getElementById("new-tab");
const presetSelect = document.getElementById("cloaking-presets");

const CLOAKING_PRESETS = [
    {
        name: "Default",
        title: "Gravitron",
        favicon: "images/GravitronSmallnobg.png"
    },
    {
        name: "Clever",
        title: "Resources",
        favicon: "https://assets.clever.com/launchpad/c1b100433/favicon.ico?1"
    },
    {
        name: "Canvas",
        title: "Dashboard",
        favicon: "https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico"
    }
];

let controller;
let controllerPromise;
let tabs = [];
let activeTabId = null;
let nextTabId = 1;

const STORAGE_KEY = "gravitron-tabs-v1";

const SEARCH_TEMPLATE = "https://google.com/search?q=%s";

function search(input, template = SEARCH_TEMPLATE) {
    try {
        const parsed = new URL(input);
        if (/^https?:$/.test(parsed.protocol)) {
            return parsed.toString();
        }
    } catch (err) {
    }

    try {
        const url = new URL(`https://${input}`);
        if (url.hostname.includes(".") && !/\s/.test(input)) {
            return url.toString();
        }
    } catch (err) {
    }

    return template.replace("%s", encodeURIComponent(input));
}

function normalizeUrl(value) {
    const input = String(value || "").trim();
    if (!input) throw new Error("Enter a website address or search query.");
    return search(input, SEARCH_TEMPLATE);
}

function getTab(id = activeTabId) {
    return tabs.find(tab => tab.id === id) || null;
}

async function ensureController() {
    if (controller) return controller;
    if (!controllerPromise) {
        controllerPromise = initBootstrap().then(instance => {
            controller = instance;
            return controller;
        }).catch(err => {
            controllerPromise = null;
            throw err;
        });
    }
    return controllerPromise;
}

function persistTabs() {
    const saved = tabs.map(tab => ({ id: tab.id, url: tab.url, title: tab.title, isHome: tab.isHome }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ tabs: saved, activeTabId }));
}

function tabTitleFromUrl(url) {
    if (!url) return "New Tab";
    try {
        const host = new URL(url).hostname.replace(/^www\./, "");
        return host || "New Tab";
    } catch {
        return "New Tab";
    }
}

function renderTab(tab) {
    const button = document.createElement("div");
    button.className = "browser-tab";
    button.dataset.tabId = String(tab.id);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-label", tab.title);
    button.tabIndex = 0;

    const title = document.createElement("span");
    title.className = "browser-tab-title";
    title.textContent = tab.title;

    const close = document.createElement("button");
    close.type = "button";
    close.className = "browser-tab-close";
    close.textContent = "×";
    close.title = "Close tab";
    close.setAttribute("aria-label", "Close tab");
    close.addEventListener("click", event => {
        event.stopPropagation();
        closeTab(tab.id);
    });

    button.append(title, close);
    button.addEventListener("click", () => switchTab(tab.id));
    button.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            switchTab(tab.id);
        }
    });
    tab.button = button;
    tab.titleElement = title;
    tabList.appendChild(button);
}

function updateTabTitle(tab, title) {
    tab.title = title || tabTitleFromUrl(tab.url);
    if (tab.titleElement) tab.titleElement.textContent = tab.title;
    if (tab.button) tab.button.setAttribute("aria-label", tab.title);
}

function createTab({ url = "", title = "New Tab", isHome = true, activate = true, id = null } = {}) {
    const tab = {
        id: id ?? nextTabId++,
        url,
        title: title || "New Tab",
        isHome,
        frame: null,
        iframe: null,
        button: null,
        titleElement: null,
        creatingFrame: null,
    };
    nextTabId = Math.max(nextTabId, Number(tab.id) + 1);
    tabs.push(tab);
    renderTab(tab);
    if (activate) switchTab(tab.id);
    persistTabs();
    return tab;
}

function switchTab(id) {
    const selected = getTab(id);
    if (!selected) return;
    activeTabId = selected.id;

    for (const tab of tabs) {
        const active = tab.id === selected.id;
        tab.button?.classList.toggle("active", active);
        tab.button?.setAttribute("aria-selected", String(active));
        tab.iframe?.classList.toggle("active", active && !tab.isHome);
    }

    if (selected.isHome) {
        frameWrapper.style.display = "none";
        address.value = selected.url || "";
        frameUrl.value = "Gravitron://home";
    } else {
        frameWrapper.style.display = "flex";
        frameUrl.value = selected.url || "";
        error.textContent = "";
        errorCode.textContent = "";
    }
    selected.button?.scrollIntoView({ block: "nearest", inline: "nearest" });
    persistTabs();
}

async function ensureTabFrame(tab) {
    if (tab.frame) return tab.frame;
    if (tab.creatingFrame) return tab.creatingFrame;

    tab.creatingFrame = (async () => {
        const sharedController = await ensureController();
        const iframe = document.createElement("iframe");
        iframe.className = "sj-tab-frame";
        iframe.setAttribute("title", tab.title || "Browser tab");
        iframe.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen; autoplay");
        iframe.setAttribute("referrerpolicy", "no-referrer");
        frameHost.appendChild(iframe);
        tab.iframe = iframe;

        const cachePlugin = new $scramjetUtils.HttpCachePlugin();
        const urlWatcher = new $scramjetUtils.UrlWatcherPlugin(url => {
            tab.url = String(url);
            updateTabTitle(tab, tabTitleFromUrl(tab.url));
            if (activeTabId === tab.id) frameUrl.value = tab.url;
            persistTabs();
        });
        const catchEscapedLinks = new $scramjetUtils.CatchEscapedLinksPlugin(url =>
            new URL(`/?goto=${encodeURIComponent(url.href)}`, location.origin)
        );

        tab.frame = sharedController.createFrame(iframe, {
            plugins: [cachePlugin, urlWatcher, catchEscapedLinks],
        });
        return tab.frame;
    })();

    try {
        return await tab.creatingFrame;
    } finally {
        tab.creatingFrame = null;
    }
}

function showErrorScreen(message, details = "") {
    frameWrapper.style.display = "none";
    error.textContent = message || "Something went wrong.";
    errorCode.textContent = details || "";
}

async function navigate(value, tabId = activeTabId) {
    const tab = getTab(tabId);
    if (!tab) throw new Error("There is no active tab.");
    const url = normalizeUrl(value);
    const frame = await ensureTabFrame(tab);
    tab.isHome = false;
    tab.url = url;
    updateTabTitle(tab, tabTitleFromUrl(url));
    if (activeTabId === tab.id) {
        frameWrapper.style.display = "flex";
        frameUrl.value = url;
        address.value = url;
        error.textContent = "";
        errorCode.textContent = "";
        tab.iframe.classList.add("active");
    }
    persistTabs();
    await frame.go(url);
    return url;
}

function closeTab(id) {
    const index = tabs.findIndex(tab => tab.id === id);
    if (index === -1) return;
    const wasActive = activeTabId === id;
    const [tab] = tabs.splice(index, 1);
    tab.iframe?.remove();
    tab.button?.remove();

    if (tabs.length === 0) {
        createTab({ isHome: true, activate: true });
        return;
    }
    if (wasActive) {
        const next = tabs[Math.min(index, tabs.length - 1)];
        switchTab(next.id);
    } else {
        persistTabs();
    }
}

function createNewTab() {
    const tab = createTab({ isHome: true, title: "New Tab", activate: true });
    address.value = "";
    return tab;
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    try {
        await navigate(address.value);
    } catch (err) {
        showErrorScreen(err.message, err.stack);
    }
});

topForm.addEventListener("submit", async event => {
    event.preventDefault();
    try {
        await navigate(frameUrl.value);
    } catch (err) {
        showErrorScreen(err.message, err.stack);
    }
});

newTabButton.addEventListener("click", createNewTab);

document.getElementById("sj-back-btn").addEventListener("click", () => {
    const tab = getTab();
    try { tab?.iframe?.contentWindow?.history.back(); } catch { /* Cross-origin access may be restricted. */ }
});

document.getElementById("sj-reload-btn").addEventListener("click", () => {
    const tab = getTab();
    try { tab?.iframe?.contentWindow?.location.reload(); } catch { /* Scramjet controls the proxied frame. */ }
});


document.addEventListener("keydown", event => {
    if (!event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === "t") {
        event.preventDefault();
        createNewTab();
    } else if (key === "w") {
        event.preventDefault();
        closeTab(activeTabId);
    } else if (key === "tab") {
        event.preventDefault();
        if (!tabs.length) return;
        const index = tabs.findIndex(tab => tab.id === activeTabId);
        const direction = event.shiftKey ? -1 : 1;
        const nextIndex = (index + direction + tabs.length) % tabs.length;
        switchTab(tabs[nextIndex].id);
    } else if (/^[1-9]$/.test(key)) {
        event.preventDefault();
        const tab = tabs[Number(key) - 1];
        if (tab) switchTab(tab.id);
    }
});


document.querySelectorAll("#sj-shortcuts .shortcut-btn").forEach(button => {
    button.addEventListener("click", async () => {
        try { await navigate(button.dataset.url); }
        catch (err) { showErrorScreen(err.message, err.stack); }
    });
});


const shortcutsContainer = document.getElementById("sj-shortcuts");
const addShortcutBtn = document.getElementById("add-shortcut");
let savedShortcuts = [];
try { savedShortcuts = JSON.parse(localStorage.getItem("gravitron-shortcuts") || "[]"); }
catch { savedShortcuts = []; }

function createShortcut(name, url) {
    const wrapper = document.createElement("div");
    wrapper.className = "shortcut-item";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "shortcut-btn";
    button.textContent = name;
    button.addEventListener("click", async () => {
        try { await navigate(url); }
        catch (err) { showErrorScreen(err.message, err.stack); }
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-shortcut";
    remove.textContent = "×";
    remove.title = "Remove shortcut";
    remove.addEventListener("click", () => {
        wrapper.remove();
        savedShortcuts = savedShortcuts.filter(item => !(item.name === name && item.url === url));
        localStorage.setItem("gravitron-shortcuts", JSON.stringify(savedShortcuts));
    });
    wrapper.append(button, remove);
    shortcutsContainer.insertBefore(wrapper, addShortcutBtn);
}

savedShortcuts.forEach(item => {
    if (item && typeof item.name === "string" && typeof item.url === "string") createShortcut(item.name, item.url);
});

addShortcutBtn?.addEventListener("click", () => {
    if (document.getElementById("shortcut-form")) return;
    const shortcutForm = document.createElement("div");
    shortcutForm.id = "shortcut-form";
    shortcutForm.innerHTML = '<input id="shortcut-name" placeholder="Name" maxlength="24"><input id="shortcut-url" placeholder="Website URL"><button type="button" id="save-shortcut">Add</button><button type="button" id="cancel-shortcut">Cancel</button>';
    shortcutsContainer.insertBefore(shortcutForm, addShortcutBtn);
    document.getElementById("save-shortcut").addEventListener("click", () => {
        const name = document.getElementById("shortcut-name").value.trim();
        let url = document.getElementById("shortcut-url").value.trim();
        if (!name || !url) return;
        try { url = normalizeUrl(url); }
        catch { alert("Please enter a valid website URL."); return; }
        const item = { name, url };
        savedShortcuts.push(item);
        localStorage.setItem("gravitron-shortcuts", JSON.stringify(savedShortcuts));
        createShortcut(name, url);
        shortcutForm.remove();
    });
    document.getElementById("cancel-shortcut").addEventListener("click", () => shortcutForm.remove());
});
const settingsModal = document.getElementById("settings-modal");
const openSettingsBtn = document.getElementById("open-settings-btn");
const closeSettingsBtn = document.getElementById("close-settings-btn");
const toggleParticles = document.getElementById("toggle-particles");
const bgParticles = document.getElementById("bg-particles");

if (localStorage.getItem("gravitron-particles") === "off") {
    toggleParticles.checked = false;
    bgParticles.style.display = "none";
}
openSettingsBtn.addEventListener("click", () => settingsModal.classList.add("open"));
closeSettingsBtn.addEventListener("click", () => settingsModal.classList.remove("open"));
settingsModal.addEventListener("click", event => {
    if (event.target === settingsModal) settingsModal.classList.remove("open");
});
toggleParticles.addEventListener("change", () => {
    const enabled = toggleParticles.checked;
    bgParticles.style.display = enabled ? "block" : "none";
    localStorage.setItem("gravitron-particles", enabled ? "on" : "off");
});

async function restoreTabs() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { saved = null; }
    if (!saved || !Array.isArray(saved.tabs) || saved.tabs.length === 0) {
        createTab({ isHome: true, activate: true });
        return;
    }
    for (const item of saved.tabs) {
        const tab = createTab({
            id: Number.isFinite(Number(item.id)) ? Number(item.id) : null,
            url: typeof item.url === "string" ? item.url : "",
            title: typeof item.title === "string" ? item.title : "New Tab",
            isHome: item.isHome !== false,
            activate: false,
        });
        if (!tab.isHome && tab.url) {
            try { await navigate(tab.url, tab.id); }
            catch (err) { console.warn("Could not restore tab", tab.url, err); tab.isHome = true; }
        }
    }
    const restoredActive = tabs.some(tab => tab.id === saved.activeTabId) ? saved.activeTabId : tabs[0].id;
    switchTab(restoredActive);
}

const goto = new URL(location.href).searchParams.get("goto");
if (goto) {
    history.replaceState(null, "", location.pathname);
    restoreTabs().then(() => navigate(goto)).catch(err => showErrorScreen(err.message, err.stack));
} else {
    restoreTabs();
}

(() => {
    const toggle = document.getElementById("toggle-cloaking");
    const titleInput = document.getElementById("cloaking-title");
    const faviconInput = document.getElementById("cloaking-favicon");
    const applyButton = document.getElementById("cloaking-apply");
    const resetButton = document.getElementById("cloaking-reset");

    if (!toggle || !titleInput || !faviconInput || !applyButton || !resetButton || !presetSelect) return;

    CLOAKING_PRESETS.forEach((preset, index) => {
    const option = document.createElement("option");

    option.value = index;
    option.textContent = preset.name;

    presetSelect.appendChild(option);
});

presetSelect.addEventListener("change", () => {
    const preset = CLOAKING_PRESETS[presetSelect.value];

    if (!preset) return;

    titleInput.value = preset.title;
    faviconInput.value = preset.favicon;
    toggle.checked = true;

    const settings = {
        enabled: true,
        title: preset.title,
        favicon: preset.favicon
    };

    localStorage.setItem("gravitron-cloaking", JSON.stringify(settings));

    applyCloaking(true, preset.title, preset.favicon);
});

    const STORAGE_KEY = "gravitron-cloaking";

    const originalTitle = document.title;
    const originalFavicon = document.querySelector('link[rel~="icon"]')?.href || "";

    let faviconElement = document.querySelector('link[rel~="icon"]');

    if (!faviconElement) {
        faviconElement = document.createElement("link");
        faviconElement.rel = "icon";
        document.head.appendChild(faviconElement);
    }

    function applyCloaking(enabled, title, favicon) {
        document.title = enabled && title ? title : originalTitle;
        faviconElement.href = enabled && favicon ? favicon : originalFavicon;
    }

    let savedSettings = {};

    try {
        savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
        savedSettings = {};
    }

    toggle.checked = savedSettings.enabled === true;
    titleInput.value = savedSettings.title || "";
    faviconInput.value = savedSettings.favicon || "";

    applyCloaking(
        toggle.checked,
        titleInput.value,
        faviconInput.value
    );

    toggle.addEventListener("change", () => {
        const settings = {
            enabled: toggle.checked,
            title: titleInput.value.trim(),
            favicon: faviconInput.value.trim()
        };

        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));

        applyCloaking(
            settings.enabled,
            settings.title,
            settings.favicon
        );
    });

    applyButton.addEventListener("click", () => {
        const settings = {
            enabled: toggle.checked,
            title: titleInput.value.trim(),
            favicon: faviconInput.value.trim()
        };

        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));

        applyCloaking(
            settings.enabled,
            settings.title,
            settings.favicon
        );
    });

    resetButton.addEventListener("click", () => {
        localStorage.removeItem(STORAGE_KEY);

        toggle.checked = false;
        titleInput.value = "";
        faviconInput.value = "";

        applyCloaking(false, "", "");
    });
})();

document.getElementById("about-blank-btn")?.addEventListener("click", () => {
    const newTab = window.open("about:blank", "_blank");
    if (!newTab) {
        alert("Pop-up blocked. Allow pop-ups for Gravitron.");
        return;
    }

    const doc = newTab.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
<head>
    <style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;}</style>
</head>
<body><iframe src="${location.href}"></iframe></body>
</html>`);
    doc.close();
});

