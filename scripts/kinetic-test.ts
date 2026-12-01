// Renders a kinetic reel through the same core path the make_kinetic_video tool uses, with local WAV voice lines.
// Build: npx esbuild scripts/kinetic-test.ts --bundle --platform=node --external:electron --external:ffmpeg-static --outfile=/tmp/rt/main.js
// Run:   xvfb-run -a npx electron /tmp/rt --no-sandbox <dir with script.json + l00.wav...> <out.mp4>
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { renderVideo } from "../electron/render";
import { finishReel } from "../electron/audio";
import { addEnvelope, audioSeconds, buildKinetic, estimateDuration, normaliseEnvelope, scheduleBeats, splitLong } from "../core/kinetic";
import { PALETTES } from "../core/templates";

const [dir, out] = process.argv.slice(-2);
app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  const lines = splitLong(JSON.parse(fs.readFileSync(path.join(dir, "script.json"), "utf8")));
  const wav = (i: number) => path.join(dir, `l${String(i).padStart(2, "0")}.wav`);
  const clips = lines.map((_: any, i: number) => fs.existsSync(wav(i)) ? { b64: fs.readFileSync(wav(i)).toString("base64"), mime: "audio/wav" } : null);
  const { beats, duration } = scheduleBeats(lines, clips.map((c: any, i: number) => c ? audioSeconds(c) + 0.04 : estimateDuration(lines[i])));
  const env: number[] = []; clips.forEach((c: any, i: number) => c && addEnvelope(env, c, beats[i].s));
  const p = PALETTES.lumi;
  const html = buildKinetic({ beats, duration, palette: { bg: p.bg, light: "#f6f5f2", a1: p.a1, a2: p.a2 },
    brand: { name: "LUMI AI Solutions", phone: "072 288 2344", website: "lumi-automation.com" }, amp: normaliseEnvelope(env, Math.ceil(duration * 30) + 2) });
  const work = path.join(dir, "work"); fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, "k.html"), html);
  const t0 = Date.now();
  const v = await renderVideo(html, 1080, 1920, duration, path.join(work, "silent.mp4"), work, { fps: 30 });
  const voice = clips.flatMap((c: any, i: number) => c ? [{ t: beats[i].s, file: wav(i) }] : []);
  await finishReel(path.join(work, "silent.mp4"), out, duration, path.join(work, "mix"), { mood: "hype", cues: v.cues, voice });
  console.log("done", duration, "s; cues", v.cues.length, Date.now() - t0, "ms");
  app.quit();
});
