// The desktop implementation of agent tools: web, images, files, rendering and video.
import { app, nativeImage } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { ImageHit, ToolHost } from "../core/tools";
import { buildDocument, ffmpegPath, renderFrames, renderPoster, renderVideo } from "./render";
import { execFile } from "node:child_process";
import { finishReel } from "./audio";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

export const workspaceRoot = () => path.join(app.getPath("userData"), "workspace");
export const jobDir = (jobId: string) => { const d = path.join(workspaceRoot(), jobId.replace(/[^a-z0-9]/gi, "")); fs.mkdirSync(path.join(d, "assets"), { recursive: true }); return d; };

const decode = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

function previewOf(buf: Buffer, width = 900): string {
  const img = nativeImage.createFromBuffer(buf);
  if (img.isEmpty()) return "";
  const s = img.getSize();
  const out = s.width > width ? img.resize({ width, quality: "good" }) : img;
  return `data:image/jpeg;base64,${out.toJPEG(82).toString("base64")}`;
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };

function pcmToWav(pcm: Buffer, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export const desktopHost: ToolHost = {
  async webSearch(query) {
    const r = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { headers: { "User-Agent": UA } });
    const html = await r.text();
    const out: { title: string; url: string; snippet: string }[] = [];
    const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 8) {
      let url = m[1];
      const u = /[?&]uddg=([^&]+)/.exec(url); if (u) url = decodeURIComponent(u[1]);
      if (url.startsWith("//")) url = "https:" + url;
      out.push({ title: decode(m[2]), url, snippet: decode(m[3]) });
    }
    return out;
  },

  async readPage(url) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    const html = await r.text();
    return decode(html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(p|div|h\d|li|br)>/gi, "\n"));
  },

  async imageSearch(query, orientation) {
    const ar = orientation === "portrait" ? "&aspect_ratio=tall" : orientation === "landscape" ? "&aspect_ratio=wide" : orientation === "square" ? "&aspect_ratio=square" : "";
    const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=12&mature=false${ar}`, { headers: { "User-Agent": "SmartAgents/1.0" } });
    if (!r.ok) throw new Error(`image search ${r.status}`);
    const b: any = await r.json();
    return (b.results || []).map((x: any): ImageHit => ({ id: String(x.id).slice(0, 8), url: x.url, thumb: x.thumbnail || x.url, source: x.provider || "openverse",
      author: x.creator, license: `${String(x.license).toUpperCase()} ${x.license_version ?? ""}`.trim(), w: x.width, h: x.height }));
  },

  async contactSheet(items) {
    const dir = path.join(workspaceRoot(), "_sheets", String(Date.now()));
    fs.mkdirSync(dir, { recursive: true });
    const files = await Promise.all(items.slice(0, 12).map(async (it, i) => {
      try { const r = await fetch(it.thumb, { headers: { "User-Agent": UA } }); const f = path.join(dir, `t${i}.jpg`); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); return `t${i}.jpg`; }
      catch { return ""; }
    }));
    const cells = files.map((f, i) => `<div class="c">${f ? `<img src="${f}">` : ""}<b>#${i}</b></div>`).join("");
    const html = `<style>.g{display:grid;grid-template-columns:repeat(4,300px);gap:10px;padding:10px;background:#111}.c{position:relative;width:300px;height:300px;background:#222;overflow:hidden}
      .c img{width:100%;height:100%;object-fit:cover}.c b{position:absolute;left:0;top:0;background:#000;color:#fff;font:700 30px Poppins;padding:2px 12px}</style><div class="g">${cells}</div>`;
    const rows = Math.ceil(files.length / 4);
    const r = await renderPoster(html, 1250, rows * 310 + 10, path.join(dir, "sheet.png"), dir);
    return previewOf(fs.readFileSync(r.png), 1000);
  },

  async download(url, jobId, name) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (!r.ok) throw new Error(`download failed ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = EXT[(r.headers.get("content-type") || "").split(";")[0]] ?? (path.extname(new URL(url).pathname).slice(1) || "jpg");
    const rel = `assets/${name}.${ext}`;
    const file = path.join(jobDir(jobId), rel);
    fs.writeFileSync(file, buf);
    return { path: file, rel, preview: previewOf(buf, 512) };
  },

  async saveBase64(b64, mime, jobId, name) {
    const buf = Buffer.from(b64, "base64");
    const rel = `assets/${name}.${EXT[mime] ?? "png"}`;
    const file = path.join(jobDir(jobId), rel);
    fs.writeFileSync(file, buf);
    return { path: file, rel, preview: previewOf(buf, 512) };
  },

  async renderDesign(jobId, html, w, h, platform, name) {
    const dir = jobDir(jobId);
    const r = await renderPoster(html, w, h, path.join(dir, `${name}.png`), dir, platform);
    return { png: r.png, preview: previewOf(fs.readFileSync(r.png), 900), issues: r.issues, outline: r.outline };
  },

  async renderVideo(jobId, html, w, h, duration, name, opts) {
    const dir = jobDir(jobId);
    const silent = path.join(dir, `${name}_silent.mp4`);
    const { cues } = await renderVideo(html, w, h, duration, silent, dir, { captions: opts.captions });
    const voice = (opts.voice ?? []).map((v, i) => {
      const buf = Buffer.from(v.b64, "base64");
      const file = path.join(dir, `${name}_vo${i}.${v.mime.includes("L16") ? "wav" : v.mime.includes("mpeg") ? "mp3" : "wav"}`);
      fs.writeFileSync(file, v.mime.includes("L16") ? pcmToWav(buf, Number(/rate=(\d+)/.exec(v.mime)?.[1] ?? 24000)) : buf);
      return { t: v.t, file };
    });
    const mp4 = path.join(dir, `${name}.mp4`);
    const cueFiles = cues.map((c: any) => String(c.sfx).startsWith("file:") && !path.isAbsolute(c.sfx.slice(5)) ? { ...c, sfx: "file:" + path.join(dir, c.sfx.slice(5)) } : c);
    await finishReel(silent, mp4, duration, path.join(dir, `${name}_audio`), { mood: opts.mood, musicFile: opts.musicFile, cues: cueFiles, voice });
    const times = Array.from({ length: 6 }, (_, i) => +(duration * (i + 0.5) / 6).toFixed(2));
    const framePaths = await renderFrames(html, w, h, times, dir, `${name}_kf`);
    const frames = framePaths.map((p) => previewOf(fs.readFileSync(p), 360));
    const strip = `<style>.s{display:flex;gap:8px;background:#111;padding:8px}.s img{width:240px;height:${Math.round(240 * h / w)}px;object-fit:cover}</style>
      <div class="s">${framePaths.map((p) => `<img src="${path.basename(p)}">`).join("")}</div>`;
    const sheet = await renderPoster(strip, 6 * 248 + 8, Math.round(240 * h / w) + 16, path.join(dir, `${name}_sheet.png`), dir);
    return { mp4, frames, sheet: previewOf(fs.readFileSync(sheet.png), 1400), cues };
  },

  async readFile(p) { return new Uint8Array(fs.readFileSync(p)); },

  async audioSearch(query, kind) {
    const r = await fetch(`https://api.openverse.org/v1/audio/?q=${encodeURIComponent(query)}&page_size=20&license_type=commercial`, { headers: { "User-Agent": UA } });
    if (!r.ok) throw new Error(`sound search failed ${r.status}`);
    const res = ((await r.json()).results ?? []).map((x: any) => ({ id: String(x.id), url: String(x.url), title: String(x.title ?? "untitled"), seconds: (x.duration ?? 0) / 1000,
      license: `CC ${String(x.license ?? "").toUpperCase()}`, author: x.creator, cat: String(x.category ?? "") }));
    return res.filter((x: any) => x.url && (kind === "sfx" ? x.seconds > 0 && x.seconds <= 12 : x.seconds >= 20 || x.cat === "music")).slice(0, 6);
  },

  async footageSearch(query, orientation, key) {
    const r = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=${orientation}&per_page=8`, { headers: { Authorization: key } });
    if (!r.ok) throw new Error(`footage search failed ${r.status}${r.status === 401 ? " - check the Pexels key" : ""}`);
    return ((await r.json()).videos ?? []).map((v: any) => {
      const files = (v.video_files ?? []).filter((f: any) => f.file_type === "video/mp4" && f.width);
      const f = files.sort((a: any, b: any) => Math.abs(Math.min(a.width, a.height) - 1080) - Math.abs(Math.min(b.width, b.height) - 1080))[0];
      return f && { id: String(v.id), url: f.link, thumb: v.image, source: "pexels", author: v.user?.name, license: "Pexels", w: f.width, h: f.height, seconds: v.duration };
    }).filter(Boolean);
  },

  async getFont(family, jobId) {
    const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@400;700;900&display=block`;
    let r = await fetch(url, { headers: { "User-Agent": UA } });
    if (!r.ok) r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}&display=block`, { headers: { "User-Agent": UA } });
    if (!r.ok) throw new Error(`Google Fonts has no family "${family}"`);
    const css = await r.text();
    const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const files: string[] = []; let out = "";
    for (const block of css.split("@font-face").slice(1)) {
      const src = /url\((https:[^)]+)\)/.exec(block)?.[1]; if (!src) continue;
      const weight = /font-weight:\s*(\d+)/.exec(block)?.[1] ?? "400", range = /unicode-range:[^;]+;/.exec(block)?.[0] ?? "";
      const ext = /\.(woff2|woff|ttf)/.exec(src)?.[1] ?? "woff2";
      const rel = `assets/font_${slug}_${weight}_${files.length}.${ext}`;
      const buf = Buffer.from(await (await fetch(src, { headers: { "User-Agent": UA } })).arrayBuffer());
      fs.writeFileSync(path.join(jobDir(jobId), rel), buf); files.push(rel);
      out += `@font-face{font-family:"${family}";font-weight:${weight};font-display:block;src:url('${rel}') format('${ext === "ttf" ? "truetype" : ext}');${range}}\n`;
    }
    if (!files.length) throw new Error(`could not download "${family}"`);
    return { css: out, files };
  },

  async analyzeMedia(file) {
    const run = (args: string[]) => new Promise<string>((res) => execFile(ffmpegPath(), args, { maxBuffer: 1 << 24 }, (_e, _o, err) => res(String(err))));
    const info = await run(["-hide_banner", "-i", file]);
    const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(info);
    const duration = m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0;
    const dir = path.join(workspaceRoot(), "media", String(Date.now())); fs.mkdirSync(dir, { recursive: true });
    const frames = 30, sheet = path.join(dir, "sheet.jpg"), audio = path.join(dir, "audio.mp3");
    if (/Video:/.test(info) && duration > 0)
      await run(["-y", "-i", file, "-vf", `fps=${(frames / duration).toFixed(4)},scale=220:-2,tile=6x5:padding=4:color=black`, "-frames:v", "1", "-q:v", "3", sheet]);
    if (/Audio:/.test(info)) await run(["-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", audio]);
    return { duration, frames, sheet: fs.existsSync(sheet) ? previewOf(fs.readFileSync(sheet), 1400) : undefined, audio: fs.existsSync(audio) ? audio : undefined };
  },

  async previewDocument(jobId, html, w, h) {
    return buildDocument(html, w, h, { fontBase: "sa-file://kit/fonts/", base: `sa-file://w/${jobId.replace(/[^a-z0-9]/gi, "")}/` });
  },
};
