// Offscreen rendering of agent designs (HTML/CSS) to PNG and MP4, inside Electron itself.
import { app, BrowserWindow } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SAFE_ZONES: Record<string, any> = {
  tiktok: { top: 0.10, bottom: 0.22, right: 0.14, left: 0.04 },
  reels: { top: 0.10, bottom: 0.22, right: 0.12, left: 0.04 },
  facebook_feed: { top: 0.03, bottom: 0.03, right: 0.03, left: 0.03 },
  facebook_story: { top: 0.12, bottom: 0.18, right: 0.05, left: 0.05 },
};

const FONT_FACES: Record<string, [string, string][]> = {
  Poppins: [["Poppins-Light.ttf", "300"], ["Poppins-Regular.ttf", "400"], ["Poppins-Medium.ttf", "500"], ["Poppins-Bold.ttf", "700"]],
  Montserrat: [["Montserrat.ttf", "100 900"]], Outfit: [["Outfit.ttf", "100 900"]], Oswald: [["Oswald.ttf", "200 700"]],
  Anton: [["Anton-Regular.ttf", "400"]], "Bebas Neue": [["BebasNeue.ttf", "400"]], "Archivo Black": [["ArchivoBlack-Regular.ttf", "400"]],
  "Gemunu Libre": [["GemunuLibre.ttf", "200 800"]], Yaldevi: [["Yaldevi.ttf", "200 700"]], "Abhaya Libre": [["AbhayaLibre-ExtraBold.ttf", "800"]],
  "Noto Sans Sinhala": [["NotoSansSinhala.ttf", "100 900"]], "Noto Serif Sinhala": [["NotoSerifSinhala.ttf", "100 900"]],
};
export const FONT_LIST = Object.keys(FONT_FACES).join(", ");

export function kitDir() {
  // dev: <root>/electron/kit ; packaged: resources/app.asar.unpacked/electron/kit
  const candidates = [path.join(app.getAppPath(), "electron", "kit"), path.join(__dirname, "..", "electron", "kit"),
    path.join(process.resourcesPath ?? "", "app.asar.unpacked", "electron", "kit")];
  return candidates.find((p) => fs.existsSync(path.join(p, "kit.js")))!;
}

export function ffmpegPath(): string {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const p: string = require("ffmpeg-static");
  return p.replace("app.asar", "app.asar.unpacked");
}

export function buildDocument(html: string, w: number, h: number, opts: { fontBase?: string; base?: string } = {}): string {
  const kit = kitDir();
  const fontUrl = (f: string) => opts.fontBase ? `${opts.fontBase}${f}` : pathToFileURL(path.join(kit, "fonts", f)).href;
  const fonts = Object.entries(FONT_FACES).flatMap(([fam, files]) => files.map(([f, wt]) =>
    `@font-face{font-family:"${fam}";src:url("${fontUrl(f)}");font-weight:${wt};font-display:block}`)).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8">${opts.base ? `<base href="${opts.base}">` : ""}<style>${fonts}</style>
<style>${fs.readFileSync(path.join(kit, "kit.css"), "utf8")}</style><style>:root{--w:${w}px;--h:${h}px}html,body{width:${w}px;height:${h}px;overflow:hidden}</style>
</head><body><div class="canvas" id="canvas">${html}</div><script>${fs.readFileSync(path.join(kit, "kit.js"), "utf8")}</script></body></html>`;
}

async function open(html: string, w: number, h: number, dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `_render_${Date.now()}.html`);
  fs.writeFileSync(file, buildDocument(html, w, h));
  const win = new BrowserWindow({ show: false, width: w, height: h, useContentSize: true, frame: false,
    webPreferences: { offscreen: true, webSecurity: false, backgroundThrottling: false, contextIsolation: true } });
  win.webContents.setFrameRate(60);
  win.setContentSize(w, h);
  await win.loadFile(file);
  await win.webContents.executeJavaScript("window.__ready");
  await settle(win);
  return { win, cleanup: () => { win.destroy(); fs.rmSync(file, { force: true }); } };
}

async function settle(win: BrowserWindow, fast = false) {
  await win.webContents.executeJavaScript("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
  win.webContents.invalidate();
  if (!fast) await new Promise((r) => setTimeout(r, 30));
}

async function qa(win: BrowserWindow, platform?: string) {
  const fn = fs.readFileSync(path.join(kitDir(), "qa.js"), "utf8");
  return win.webContents.executeJavaScript(`(${fn})([${JSON.stringify(SAFE_ZONES[platform ?? ""] ?? null)}])`);
}

async function capture(win: BrowserWindow, w: number, h: number) {
  let img = await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h });
  const s = img.getSize();
  if (s.width !== w || s.height !== h) img = img.resize({ width: w, height: h, quality: "best" });
  return img;
}

export interface RenderResult { png: string; issues: any[]; outline: { tag: string; text: string; x: number; y: number; w: number; h: number }[] }

/** Static design -> PNG. Also returns QA issues and an outline of the elements (used by the Studio animation). */
export async function renderPoster(html: string, w: number, h: number, outPng: string, dir: string, platform?: string): Promise<RenderResult> {
  const { win, cleanup } = await open(html, w, h, dir);
  try {
    await win.webContents.executeJavaScript("window.__seek(1e6)");
    await settle(win);
    const issues = await qa(win, platform);
    const outline = await win.webContents.executeJavaScript(`[...document.querySelectorAll('#canvas > *')].filter(e => e.tagName !== 'STYLE' && e.tagName !== 'SCRIPT')
      .map(e => { const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), text: (e.innerText || e.getAttribute('alt') || '').trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height }; })`);
    const img = await capture(win, w, h);
    fs.writeFileSync(outPng, img.toPNG());
    return { png: outPng, issues, outline };
  } finally { cleanup(); }
}

/** Key frames of a motion design (for the critic and the Studio timeline). */
export async function renderFrames(html: string, w: number, h: number, times: number[], dir: string, prefix: string) {
  const { win, cleanup } = await open(html, w, h, dir);
  const out: string[] = [];
  try {
    for (const t of times) {
      await win.webContents.executeJavaScript(`window.__seek(${t})`);
      await settle(win);
      const p = path.join(dir, `${prefix}_${t.toFixed(2)}.jpg`);
      fs.writeFileSync(p, (await capture(win, w, h)).toJPEG(88));
      out.push(p);
    }
    return out;
  } finally { cleanup(); }
}

/** Motion design -> silent MP4, frame-accurate (every CSS animation is seeked per frame). */
export async function renderVideo(html: string, w: number, h: number, duration: number, outMp4: string, dir: string,
  opts: { fps?: number; captions?: any[]; onProgress?: (p: number) => void } = {}) {
  const fps = opts.fps ?? 30;
  const { win, cleanup } = await open(html, w, h, dir);
  try {
    if (opts.captions?.length) await win.webContents.executeJavaScript(`window.__setCaptions(${JSON.stringify(opts.captions)})`);
    const cues = await win.webContents.executeJavaScript("window.__cues()");
    const ff = spawn(ffmpegPath(), ["-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg",
      "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", outMp4]);
    const done = new Promise<void>((res, rej) => { ff.on("close", (c) => c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`))); ff.on("error", rej); });
    const total = Math.round(duration * fps);
    for (let i = 0; i < total; i++) {
      await win.webContents.executeJavaScript(`window.__seek(${i / fps})`);
      await settle(win, true);
      const jpg = (await capture(win, w, h)).toJPEG(93);
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
      if (i % 15 === 0) opts.onProgress?.(i / total);
    }
    ff.stdin.end();
    await done;
    return { mp4: outMp4, cues };
  } finally { cleanup(); }
}
