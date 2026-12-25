// The desktop window for Nilly's Realm. It opens the live website, so the game itself is
// always the site's current version; this file is only the window around it.

const { app, BrowserWindow, Menu, screen, session, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");

/** The site. Run from the source (`npm start -- --url=http://localhost:5173`), another may be given. */
const START = new URL((!app.isPackaged && app.commandLine.getSwitchValue("url")) || "https://nillysrealm.com/");

/**
 * What the site may use without asking; everything else (camera, location, ...) is refused.
 * The site's lock on Ctrl+W, T and N in fullscreen ("keyboardLock") is refused too: nothing
 * here takes those keys from the game, and on Linux the desktop asks the player about it.
 */
const ALLOWED = new Set(["fullscreen", "clipboard-read", "clipboard-sanitized-write", "pointerLock"]);

const WEB_PREFERENCES = {
  // The page is a website: no Node, its own world, sandboxed (Electron's defaults, said aloud).
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
  // The game keeps its frame rate behind other windows, as a fight goes on there.
  backgroundThrottling: false,
  spellcheck: false,
};

const ICON = path.join(__dirname, "icon.png");

function parse(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function ownSite(url) {
  return parse(url)?.origin === START.origin;
}

/** Opens a link in the player's own browser; only web links, never files or other programs. */
function openOutside(url) {
  const to = parse(url);
  if (to && (to.protocol === "https:" || to.protocol === "http:")) void shell.openExternal(to.href);
}

// ---- The window's place, kept between runs ----

const placeFile = () => path.join(app.getPath("userData"), "window.json");

function savedPlace() {
  const fallback = { width: 1280, height: 800, maximized: true, fullscreen: false };
  try {
    const p = JSON.parse(fs.readFileSync(placeFile(), "utf8"));
    if (![p.x, p.y, p.width, p.height].every(Number.isFinite)) return fallback;
    // On a screen that's since been unplugged, it would open out of sight.
    const area = screen.getDisplayMatching(p).workArea;
    const seen =
      p.x < area.x + area.width - 50 && p.x + p.width > area.x + 50 && p.y >= area.y - 10 && p.y < area.y + area.height - 50;
    return seen ? p : { ...fallback, maximized: p.maximized === true, fullscreen: p.fullscreen === true };
  } catch {
    return fallback;
  }
}

function keepPlace(win, fullscreen) {
  try {
    // Out of fullscreen the next time, the window fills the screen.
    const maximized = fullscreen || win.isMaximized();
    fs.writeFileSync(placeFile(), JSON.stringify({ ...win.getNormalBounds(), maximized, fullscreen }));
  } catch {
    // Only a convenience: the window opens at its default place next time.
  }
}

// ---- The window ----

let main = null;

function openGame() {
  const { maximized, fullscreen: startFullscreen, ...bounds } = savedPlace();
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 640,
    minHeight: 480,
    show: false,
    title: "Nilly's Realm",
    backgroundColor: "#000000",
    icon: ICON,
    webPreferences: WEB_PREFERENCES,
  });
  main = win;
  if (maximized) win.maximize();
  win.show();

  // Fullscreen is the page's own, so the game's button, its key and Esc all leave it. It
  // starts as the player last left it (at first, off), and a reload, which ends it, puts it back.
  let fullscreen = false;
  let wanted = startFullscreen === true;
  win.on("enter-html-full-screen", () => (fullscreen = true));
  win.on("leave-html-full-screen", () => (fullscreen = false));
  win.on("close", () => keepPlace(win, fullscreen || wanted));
  win.on("closed", () => {
    main = null;
    // Popped-out panels are nothing without the game.
    app.quit();
  });

  const page = win.webContents;
  const load = () => {
    wanted ||= fullscreen;
    void win.loadURL(START.href);
  };
  page.on("did-finish-load", () => {
    if (!wanted || !ownSite(page.getURL())) return;
    wanted = false;
    // `true`: as if on a click, which pages need for fullscreen.
    page.executeJavaScript('document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {})', true).catch(() => {});
  });
  page.on("did-fail-load", (_e, code, _text, _url, isMainFrame) => {
    // -3: a load given up for another, not a failure.
    if (isMainFrame && code !== -3) void win.loadFile(path.join(__dirname, "offline.html"), { query: { to: START.href } });
  });
  page.on("render-process-gone", (_e, details) => {
    if (details.reason !== "clean-exit") load();
  });
  page.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown" || input.isAutoRepeat) return;
    if (input.control || input.alt || input.meta || input.shift) return;
    // The two browser keys worth keeping: F5 gets a new version of the game, F12 helps with bug reports.
    if (input.key === "F5") {
      e.preventDefault();
      load();
    } else if (input.key === "F12") {
      e.preventDefault();
      page.toggleDevTools();
    }
  });

  load();
}

// Every page, popped-out panels and forum windows included.
app.on("web-contents-created", (_e, page) => {
  page.setWindowOpenHandler(({ url }) => {
    // The game's popped-out panels are blank windows it fills in; the forum and wiki stay
    // in the app, where the player is logged in. Everything else is for their browser.
    if (url === "" || url === "about:blank" || ownSite(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: { icon: ICON, backgroundColor: "#000000", webPreferences: WEB_PREFERENCES },
      };
    }
    openOutside(url);
    return { action: "deny" };
  });
  page.on("will-navigate", (e) => {
    if (ownSite(e.url)) return;
    e.preventDefault();
    openOutside(e.url);
  });
  page.on("will-attach-webview", (e) => e.preventDefault());
});

// ---- Updates of this window (the game's own come with the site) ----

/** Whether this copy can replace itself: the installed one on Windows, the AppImage on Linux. */
function updatable() {
  if (!app.isPackaged) return false;
  if (process.platform === "linux") return Boolean(process.env.APPIMAGE);
  // The zip's copy would download the installer and leave the player with two.
  return process.platform === "win32" && fs.existsSync(path.join(path.dirname(process.execPath), "Uninstall Nilly's Realm.exe"));
}

/** Downloads a newer release, if there is one, and puts it in place when the player quits. */
function checkForUpdate() {
  if (!updatable()) return;
  autoUpdater.autoInstallOnAppQuit = true;
  // Never in the way of playing: a check that fails is made again at the next start.
  autoUpdater.on("error", () => {});
  autoUpdater.checkForUpdates().catch(() => {});
}

// Laptops with two graphics cards: the fast one.
app.commandLine.appendSwitch("force_high_performance_gpu");

// Linux with HDR on: Chromium's own color management on Wayland shows ordinary colors washed
// out (KDE bug 510581). The game is plain sRGB, which the desktop shows right when left to it.
if (process.platform === "linux") {
  const off = app.commandLine.getSwitchValue("disable-features");
  app.commandLine.appendSwitch("disable-features", [off, "WaylandWpColorManagerV1"].filter(Boolean).join(","));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!main) return;
    if (main.isMinimized()) main.restore();
    main.focus();
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(() => {
    // No menu, so none of its shortcuts: Ctrl+W, Ctrl+R and the rest go to the game.
    Menu.setApplicationMenu(null);
    const allowed = (permission, origin) => ALLOWED.has(permission) && ownSite(origin);
    session.defaultSession.setPermissionRequestHandler((page, permission, answer, details) =>
      answer(allowed(permission, details.requestingUrl || page.getURL())),
    );
    session.defaultSession.setPermissionCheckHandler((_page, permission, origin) => allowed(permission, origin));
    openGame();
    checkForUpdate();
  });
}
