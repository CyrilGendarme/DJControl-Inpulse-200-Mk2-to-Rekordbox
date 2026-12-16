// RekordJog Minilab desktop: the interface (web build served from disk under app://) behind the
// Popuri splash, and the engine (MIDI bridge + rekordbox automation) in this process.
const { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { showSplash } = require("./vendor/popuri-kit/src/electron/splash.cjs");
const { Engine } = require("./dist/engine.cjs");

const WEB = path.join(__dirname, "web");
const RESOURCES = app.isPackaged ? path.join(process.resourcesPath, "app.asar.unpacked", "resources") : path.join(__dirname, "resources");
const SMOKE = process.argv.includes("--smoke");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let engine = null;

function serveApp() {
  protocol.handle("app", (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(WEB, decodeURIComponent(pathname)));
    if (!file.startsWith(WEB)) return new Response("forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function isSafeExternal(url) {
  try {
    return ["https:", "http:", "mailto:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function createWindow() {
  const icon = path.join(__dirname, "build", "icon.png");
  const splash = SMOKE ? null : showSplash({ appName: "RekordJog Minilab", icon });
  win = new BrowserWindow({
    icon,
    width: 1180,
    height: 860,
    minWidth: 820,
    minHeight: 600,
    show: false,
    backgroundColor: "#111111",
    autoHideMenuBar: true,
    title: "RekordJog Minilab",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternal(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("app://")) {
      e.preventDefault();
      if (isSafeExternal(url)) shell.openExternal(url);
    }
  });
  win.once("ready-to-show", () => (splash ? splash.handOver(win) : win.show()));
  win.on("closed", () => (win = null));
  win.loadURL("app://local/index.html");

  if (SMOKE) {
    win.webContents.once("did-finish-load", async () => {
      await new Promise((r) => setTimeout(r, 2500));
      const report = await win.webContents.executeJavaScript(`(async () => {
        const text = () => document.body.innerText;
        const snap = await window.rekordjog.getSnapshot();
        // press pad 2 and FX1 slot 1 in the app's virtual MiniLab
        window.rekordjog.inject([[0x99, 37, 100], [0x89, 37, 0], [0x90, 48, 100], [0x80, 48, 0]]);
        await new Promise(r => setTimeout(r, 300));
        const after = await window.rekordjog.getSnapshot();
        location.hash = '#/credits';
        await new Promise(r => setTimeout(r, 1500));
        const credits = text();
        return {
          title: document.title,
          ports: Object.fromEntries(Object.entries(snap.ports).map(([k, v]) => [k, (v.open ? 'open ' : 'closed ') + (v.name || v.pattern)])),
          bridge: snap.bridge,
          startup: snap.startup.phase,
          padsAfter: after.pads, fx1Active: after.fx1.map(s => s.active), screen: after.screen,
          rekordbox: after.rekordbox,
          creditsMentionsOriginal: credits.includes('Kondratiev'),
          creditsListsApps: ['Followed', 'Beatmatched', 'Easy 45 to 33', 'Track to Something'].filter(a => credits.toLowerCase().includes(a.toLowerCase())),
          creditsListsSelf: credits.toLowerCase().includes('rekordjog minilab'),
        };
      })()`);
      // RJ_SHOTS=<folder>: screenshots of the three pages
      if (process.env.RJ_SHOTS) {
        const fs = require("node:fs");
        for (const page of ["", "setup", "credits"]) {
          await win.webContents.executeJavaScript(`location.hash = '#/${page}'`);
          await new Promise((r) => setTimeout(r, 1200));
          const img = await win.webContents.capturePage();
          fs.writeFileSync(path.join(process.env.RJ_SHOTS, `${page || "live"}.png`), img.toPNG());
        }
      }
      console.log("SMOKE", JSON.stringify(report));
      app.quit();
    });
  }
}

function registerIpc() {
  ipcMain.handle("rj:snapshot", () => engine.snapshot());
  ipcMain.handle("rj:settings", () => engine.settings);
  ipcMain.handle("rj:set-settings", (_e, s) => engine.setSettings(s));
  ipcMain.on("rj:inject", (_e, messages) => {
    if (Array.isArray(messages)) engine.inject(messages.filter((m) => Array.isArray(m) && m.every((b) => Number.isInteger(b) && b >= 0 && b < 256)));
  });
  ipcMain.on("rj:bridge", (_e, on) => engine.setBridge(!!on));
  ipcMain.on("rj:prepare", () => void engine.prepare());
  ipcMain.on("rj:cancel-prepare", () => engine.cancelPrepare());
  ipcMain.on("rj:rescan", () => engine.rescan());
  ipcMain.on("rj:show-mapping", () => shell.showItemInFolder(path.join(RESOURCES, "Minilab3.csv")));
  ipcMain.handle("rj:pick-exe", async () => {
    const r = await dialog.showOpenDialog(win, {
      title: "Where is rekordbox.exe?",
      defaultPath: "C:\\Program Files\\rekordbox",
      filters: [{ name: "rekordbox", extensions: ["exe"] }],
      properties: ["openFile"],
    });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.on("open-external", (_e, url) => {
    if (typeof url === "string" && isSafeExternal(url)) shell.openExternal(url);
  });
}

app.whenReady().then(() => {
  serveApp();
  engine = new Engine({
    userData: app.getPath("userData"),
    resources: RESOURCES,
    emitSnapshot: (s) => send("rj:snapshot", s),
    emitMonitor: (m) => send("rj:monitor", m),
  });
  registerIpc();
  createWindow();
  // smoke runs: no rekordbox automation, nothing sent to rekordbox
  if (SMOKE) {
    engine.settings.prepareOnLaunch = false;
    engine.dryRun = true;
  }
  engine.start();
  app.on("activate", () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});
app.on("before-quit", () => engine?.stop());
app.on("window-all-closed", () => process.platform !== "darwin" && app.quit());
