// Electron main process: windows, splash, the core engine, IPC bridge and webview security.
import { app, BrowserWindow, desktopCapturer, ipcMain, nativeTheme, net, protocol, safeStorage, shell, session } from "electron";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { desktopHost, workspaceRoot } from "./host";
import { ffmpegPath, kitDir } from "./render";
import fs from "node:fs";
import path from "node:path";
import { Engine } from "../core/engine";
import { Store } from "../core/store";
import type { CoreEvent } from "../core/types";

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const ROOT = path.join(__dirname, "..");
const SPLASH_MIN_MS = 2600;

let main: BrowserWindow | null = null;
const popups = new Map<string, BrowserWindow>();

// sa-file://kit/... = render kit (fonts), sa-file://w/<job>/... = studio workspace files
protocol.registerSchemesAsPrivileged([{ scheme: "sa-file", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
let engine: Engine;

// Methods the UI may call. Everything else on the engine stays private.
const ALLOWED = new Set([
  "snapshot", "previewVoice", "upsert", "remove", "updateSettings", "updateUser", "updateBusiness", "setPrice",
  "saveProvider", "refreshModels", "removeProvider",
  "createConversation", "renameConversation", "sendMessage", "pause", "resume", "stop", "skip",
  "addParticipant", "removeParticipant",
  "addMemory", "updateMemory",
  "createApproval", "commentApproval", "decideApproval", "hasAccess",
  "studyPage", "planActions", "reportActions", "getOffice", "studioPreview", "publish",
]);

function dbFile() {
  const dir = app.getPath("userData");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "smart-agents-data.json");
}

// API keys are encrypted at rest with the OS keychain (Windows DPAPI / macOS Keychain / libsecret).
function sealKeys(json: string, seal: boolean): string {
  if (!safeStorage.isEncryptionAvailable()) return json;
  const db = JSON.parse(json);
  for (const p of db.providers ?? []) {
    if (!p.apiKey) continue;
    if (seal && !p.apiKey.startsWith("enc:")) p.apiKey = "enc:" + safeStorage.encryptString(p.apiKey).toString("base64");
    else if (!seal && p.apiKey.startsWith("enc:")) {
      try { p.apiKey = safeStorage.decryptString(Buffer.from(p.apiKey.slice(4), "base64")); } catch { p.apiKey = ""; }
    }
  }
  return JSON.stringify(db);
}

function startEngine() {
  const file = dbFile();
  const store = new Store({
    read: () => (fs.existsSync(file) ? sealKeys(fs.readFileSync(file, "utf8"), false) : null),
    write: (data) => { // atomic write so a crash never corrupts the data file
      fs.writeFileSync(file + ".tmp", sealKeys(data, true));
      fs.renameSync(file + ".tmp", file);
    },
  });
  engine = new Engine(store, (e: CoreEvent) => {
    if (e.type === "open-window") { openPopup(e.kind, e.id); return; }
    for (const w of [main, ...popups.values()]) if (w && !w.isDestroyed()) w.webContents.send("core:event", e);
  }, desktopHost);
  app.on("before-quit", () => store.flush());
  ipcMain.handle("core", async (_e, method: string, args: any[]) => {
    if (!ALLOWED.has(method)) throw new Error(`method not allowed: ${method}`);
    return (engine as any)[method](...(args || []));
  });
}

function load(win: BrowserWindow, page: "index.html" | "splash.html", hash = "") {
  if (DEV_URL) win.loadURL(`${DEV_URL}/${page === "index.html" ? "" : page}${hash ? "#" + hash : ""}`);
  else win.loadFile(path.join(ROOT, "dist", page), hash ? { hash } : undefined);
}

/** Live Studio / Meeting windows (one per job or conversation). */
function openPopup(kind: "studio" | "meeting", id: string) {
  const key = `${kind}:${id}`;
  const existing = popups.get(key);
  if (existing && !existing.isDestroyed()) { existing.show(); existing.focus(); return; }
  const dark = engine.db.settings.theme !== "light";
  const win = new BrowserWindow({
    width: kind === "studio" ? 1560 : 1280, height: kind === "studio" ? 940 : 800, minWidth: 980, minHeight: 640,
    title: kind === "studio" ? "Smart Agents Studio" : "Smart Agents Meeting", backgroundColor: dark ? "#07080f" : "#f4f6fb",
    autoHideMenuBar: true, icon: path.join(ROOT, "assets", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  load(win, "index.html", `/${kind}/${id}`);
  popups.set(key, win);
  win.on("closed", () => popups.delete(key));
}

function createWindows() {
  const dark = engine.db.settings.theme !== "light";
  nativeTheme.themeSource = dark ? "dark" : "light";
  const icon = path.join(ROOT, "assets", "icon.png");

  const splash = new BrowserWindow({ width: 560, height: 420, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, show: true, center: true, skipTaskbar: true, icon, webPreferences: { contextIsolation: true } });
  load(splash, "splash.html");
  const shownAt = Date.now();

  main = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1100, minHeight: 700, show: false, icon,
    backgroundColor: dark ? "#0b0d14" : "#f4f6fb", title: "Smart Agents",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false,
      webviewTag: true, sandbox: false },
  });
  load(main, "index.html");
  main.once("ready-to-show", () => {
    setTimeout(() => { splash.destroy(); main?.show(); }, Math.max(0, SPLASH_MIN_MS - (Date.now() - shownAt)));
  });

  // links open in the user's browser, never inside the app window
  main.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });

  // embedded browser (social accounts): no node, no preload, own persistent login session
  main.webContents.on("will-attach-webview", (_e, prefs, params) => {
    delete (prefs as any).preload;
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    if (!params.partition?.startsWith("persist:sa-")) params.partition = "persist:sa-social";
  });
}

app.whenReady().then(() => {
  // a normal Chrome user agent so social sites show their full web apps
  const ua = session.defaultSession.getUserAgent().replace(/Electron\/\S+\s?/, "").replace(/smart-agents\/\S+\s?/i, "");
  session.fromPartition("persist:sa-social").setUserAgent(ua);
  protocol.handle("sa-file", (req) => {
    const u = new URL(req.url);
    const root = u.host === "kit" ? kitDir() : u.host === "w" ? workspaceRoot() : "";
    const file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!root || !file.startsWith(root)) return new Response("forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // window recording (Studio / Meeting): the window records itself
  session.defaultSession.setDisplayMediaRequestHandler(async (req, cb) => {
    const win = BrowserWindow.fromWebContents(req.frame?.top ? (req as any).frame.top.webContents ?? main!.webContents : main!.webContents);
    const sources = await desktopCapturer.getSources({ types: ["window", "screen"] });
    const mine = sources.find((s) => s.id === win?.getMediaSourceId()) ?? sources.find((s) => s.name.startsWith("Smart Agents")) ?? sources[0];
    cb({ video: mine });
  });
  ipcMain.handle("open-window", (_e, kind: "studio" | "meeting", id: string) => openPopup(kind, id));
  ipcMain.handle("save-recording", async (_e, bytes: Uint8Array, name: string) => {
    const dir = path.join(app.getPath("videos"), "Smart Agents");
    fs.mkdirSync(dir, { recursive: true });
    const webm = path.join(dir, `${name}.webm`);
    fs.writeFileSync(webm, Buffer.from(bytes));
    const mp4 = webm.replace(/\.webm$/, ".mp4");
    await new Promise<void>((res) => { const p = spawn(ffmpegPath(), ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-preset", "veryfast",
      "-crf", "20", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-movflags", "+faststart", mp4]); p.on("close", () => res()); });
    const out = fs.existsSync(mp4) ? mp4 : webm;
    if (out === mp4) fs.rmSync(webm, { force: true });
    shell.showItemInFolder(out);
    return out;
  });
  ipcMain.handle("show-file", (_e, p: string) => { if (p && fs.existsSync(p)) shell.showItemInFolder(p); });
  ipcMain.handle("open-file", (_e, p: string) => { if (p && fs.existsSync(p)) shell.openPath(p); });
  startEngine();
  createWindows();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindows(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
