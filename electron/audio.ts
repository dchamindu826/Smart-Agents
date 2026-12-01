// Procedural sound design (no licences, no network) + ffmpeg mixer: SFX, music beds, voice-over ducking, -14 LUFS.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ffmpegPath } from "./render";

const SR = 44100;
type Stereo = [Float32Array, Float32Array];

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const noise = () => rnd() * 2 - 1;
const N = (sec: number) => Math.max(1, Math.round(sec * SR));
const mono = (n: number) => new Float32Array(n);

function env(n: number, attack: number, release: number) {
  const e = mono(n); const a = Math.max(1, N(attack));
  for (let i = 0; i < n; i++) e[i] = Math.exp(-i / (release * SR)) * (i < a ? i / a : 1);
  return e;
}
function swell(n: number, peak: number) {
  const e = mono(n);
  for (let i = 0; i < n; i++) { const x = i / n; e[i] = x < peak ? (x / peak) ** 2 : ((1 - x) / (1 - peak)) ** 1.5; }
  return e;
}

/** Band-pass filtered noise whose centre frequency glides (whooshes, risers). */
function sweep(sec: number, f0: number, f1: number, fEnd?: number, q = 1.4) {
  const n = N(sec); const out = mono(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b2 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < n; i++) {
    if (i % 32 === 0) {
      const k = i / n;
      const f = fEnd == null ? f0 * (f1 / f0) ** k : k < 0.6 ? f0 * (f1 / f0) ** (k / 0.6) : f1 * (fEnd / f1) ** ((k - 0.6) / 0.4);
      const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al;
      b0 = al / a0; b2 = -al / a0; a1 = (-2 * Math.cos(w)) / a0; a2 = (1 - al) / a0;
    }
    const x = noise();
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y;
  }
  return normalize1(out);
}

function lowpass(x: Float32Array, f: number) {
  const a = Math.exp(-2 * Math.PI * f / SR); let y = 0;
  for (let i = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; x[i] = y; }
  return x;
}
function highpass(x: Float32Array, f: number) {
  const lp = lowpass(Float32Array.from(x), f);
  for (let i = 0; i < x.length; i++) x[i] -= lp[i];
  return x;
}
function normalize1(x: Float32Array, peak = 1) { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] = x[i] / m * peak; return x; }
function mul(a: Float32Array, b: Float32Array) { for (let i = 0; i < a.length; i++) a[i] *= b[i]; return a; }
function pan(m: Float32Array, p = 0): Stereo {
  const l = Math.cos((p + 1) * Math.PI / 4), r = Math.sin((p + 1) * Math.PI / 4);
  return [m.map((v) => v * l), m.map((v) => v * r)];
}

/** Cheap stereo Schroeder reverb. */
function reverb([L, R]: Stereo, size = 1, mix = 0.25): Stereo {
  const tail = N(size * 0.8);
  const run = (x: Float32Array, spread: number) => {
    const n = x.length + tail; const out = mono(n);
    for (const d0 of [1116, 1188, 1277, 1356]) {
      const d = Math.round((d0 + spread) * size); const buf = mono(d); let k = 0;
      for (let i = 0; i < n; i++) { const inp = i < x.length ? x[i] : 0; const y = buf[k]; buf[k] = inp + y * 0.8; k = (k + 1) % d; out[i] += y * 0.25; }
    }
    for (const d0 of [556, 441]) {
      const d = d0 + spread; const buf = mono(d); let k = 0;
      for (let i = 0; i < n; i++) { const b = buf[k]; const y = -out[i] + b; buf[k] = out[i] + b * 0.5; k = (k + 1) % d; out[i] = y; }
    }
    for (let i = 0; i < n; i++) out[i] = (i < x.length ? x[i] : 0) * (1 - mix) + out[i] * mix;
    return out;
  };
  return [run(L, 0), run(R, 23)];
}
function norm2([L, R]: Stereo, peak = 0.89): Stereo {
  let m = 1e-9; for (const c of [L, R]) for (const v of c) m = Math.max(m, Math.abs(v));
  return [L.map((v) => v / m * peak), R.map((v) => v / m * peak)];
}

// ------------------------------------------------------------------ effects
const sine = (n: number, f: (t: number) => number) => { const o = mono(n); let ph = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * f(i / SR) / SR; o[i] = Math.sin(ph); } return o; };

export const SFX: Record<string, () => Stereo> = {
  whoosh: () => { const m = mul(sweep(0.7, 250, 3500, 700), swell(N(0.7), 0.6)); const n = m.length;
    const L = m.map((v, i) => v * Math.cos((i / n * 1.6 - 0.8 + 1) * Math.PI / 4)), R = m.map((v, i) => v * Math.sin((i / n * 1.6 - 0.8 + 1) * Math.PI / 4));
    return norm2(reverb([L, R], 0.6, 0.15)); },
  swoosh: () => norm2(pan(mul(sweep(0.32, 900, 6000, 2000, 2), swell(N(0.32), 0.45)), 0.2)),
  pop: () => norm2(reverb(pan(mul(sine(N(0.12), (t) => 250 + 900 * Math.exp(-t * 25)), env(N(0.12), 0.001, 0.03))), 0.3, 0.12), 0.8),
  click: () => norm2(pan(mul(highpass(Float32Array.from({ length: N(0.012) }, noise), 3000), env(N(0.012), 0.0005, 0.003))), 0.6),
  impact: () => { const n = N(1.4); const sub = mul(sine(n, (t) => 38 + 40 * Math.exp(-t * 18)), env(n, 0.002, 0.45));
    const hit = mul(lowpass(Float32Array.from({ length: n }, noise), 1800), env(n, 0.001, 0.06));
    return norm2(reverb(pan(sub.map((v, i) => v + hit[i] * 0.6)), 1.6, 0.3)); },
  riser: () => { const d = 1.6, n = N(d); const nz = sweep(d, 200, 6000, undefined, 2.2); const tone = sine(n, (t) => 180 * 6 ** (t / d));
    const m = nz.map((v, i) => (v + tone[i] * 0.35) * (i / n) ** 2.2); for (let i = n - N(0.01); i < n; i++) m[i] *= (n - i) / N(0.01);
    return norm2(reverb(pan(m), 0.8, 0.2)); },
  shimmer: () => { const n = N(1.8); const m = mono(n);
    [1, 2.76, 5.4, 8.93].forEach((r, k) => { for (let i = 0; i < n; i++) m[i] += Math.sin(2 * Math.PI * 1320 * r * i / SR) * Math.exp(-(i / SR) * (2 + k * 1.5)) / (k + 1); });
    return norm2(reverb(pan(mul(m, env(n, 0.002, 1))), 1.4, 0.35), 0.7); },
  chime: () => { const n = N(2.2); const L = mono(n), R = mono(n);
    [1046.5, 1318.5, 1568, 2093].forEach((f, k) => { const o = N(k * 0.09); for (let i = 0; i + o < n && i < N(1.4); i++) {
      const t = i / SR; const v = [1, 2.76, 5.4].reduce((a, r, j) => a + Math.sin(2 * Math.PI * f * r * t) * Math.exp(-t * (3 + j * 2)) / (j + 1), 0) * 0.5;
      L[i + o] += v; R[i + o] += v; } });
    return norm2(reverb([L, R], 1.2, 0.3), 0.8); },
  sub_drop: () => { const d = 1.3, n = N(d); return norm2(pan(mul(sine(n, (t) => 90 * 0.35 ** (t / d)), env(n, 0.003, 0.7)))); },
  glitch: () => { const n = N(0.35); const m = mono(n); let i = 0;
    while (i < n) { const len = N(0.008 + rnd() * 0.03); const f = 200 + rnd() * 2800; const on = rnd() > 0.2; const tone = rnd() < 0.5;
      for (let j = 0; j < len && i < n; j++, i++) m[i] = on ? (tone ? Math.sin(2 * Math.PI * f * j / SR) : noise() * 0.7) : 0; }
    return norm2(pan(m), 0.6); },
  typing: () => { const n = N(1); const L = mono(n), R = mono(n); const c = SFX.click();
    for (let k = 0; k < 14; k++) { const o = N(k / 14 + (rnd() - 0.5) * 0.02); const g = 0.4 + rnd() * 0.6;
      for (let i = 0; i < c[0].length && o + i < n; i++) { L[o + i] += c[0][i] * g; R[o + i] += c[1][i] * g; } }
    return norm2([L, R], 0.6); },
};

// ------------------------------------------------------------------ music bed
const MOODS: Record<string, { prog: [number, boolean][]; bpm: number }> = {
  upbeat: { prog: [[57, true], [53, false], [48, false], [55, false]], bpm: 118 },
  inspire: { prog: [[48, false], [55, false], [57, true], [53, false]], bpm: 100 },
  dark: { prog: [[45, true], [45, true], [41, false], [43, false]], bpm: 92 },
  hype: { prog: [[50, true], [46, false], [53, false], [48, false]], bpm: 128 },
};
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

export function music(dur: number, mood = "upbeat"): Stereo {
  const { prog, bpm } = MOODS[mood] ?? MOODS.upbeat;
  const beat = 60 / bpm, bar = beat * 4, n = N(dur);
  const L = mono(n), R = mono(n), duck = new Float32Array(n).fill(1);
  const add = (src: Stereo | Float32Array, at: number, g = 1, ducked = false) => {
    const o = N(at); const [l, r] = src instanceof Float32Array ? [src, src] : src;
    for (let i = 0; i < l.length && o + i < n; i++) { const d = ducked ? duck[o + i] : 1; L[o + i] += l[i] * g * d; R[o + i] += r[i] * g * d; }
  };
  const kick = mul(sine(N(0.35), (t) => 45 + 110 * Math.exp(-t * 30)), env(N(0.35), 0.001, 0.12));
  const hat = mul(highpass(Float32Array.from({ length: N(0.05) }, noise), 7000), env(N(0.05), 0.0005, 0.012));
  const clap = reverb(pan(mul(highpass(lowpass(lowpass(Float32Array.from({ length: N(0.15) }, noise), 3500), 3500), 1000), env(N(0.15), 0.001, 0.035))), 0.35, 0.12);
  for (let b = 0; b * beat < dur; b++) {
    const t = b * beat; add(kick, t, 0.9);
    const k = N(t), len = N(beat * 0.6);
    for (let i = 0; i < len && k + i < n; i++) duck[k + i] = Math.min(duck[k + i], 0.35 + 0.65 * (i / len) ** 0.6);
    if (b % 4 === 1 || b % 4 === 3) add(clap, t, 0.28);
    add(hat, t + beat / 2, 0.18); add(hat, t + beat * 0.75, 0.07);
  }
  for (let i = 0; i * bar < dur; i++) {
    const [root, minor] = prog[i % prog.length], seg = N(bar);
    const pad = mono(seg);
    for (const m of [root, root + (minor ? 3 : 4), root + 7, root + 12]) for (const det of [0.997, 1.003]) {
      const f = mtof(m + 12) * det; for (let j = 0; j < seg; j++) pad[j] += (Math.sin(2 * Math.PI * f * j / SR) + 0.35 * Math.sin(4 * Math.PI * f * j / SR) + 0.15 * Math.sin(6 * Math.PI * f * j / SR)) * 0.035;
    }
    lowpass(lowpass(lowpass(pad, 1200), 1200), 1600);
    for (let j = 0; j < seg; j++) pad[j] *= Math.min(1, j / N(0.3), (seg - j) / N(0.1));
    add(pad, i * bar, 1, true);
    for (let q = 0; q < 8; q++) {
      const bn = N(beat / 2 * 0.9); const f = mtof(root - 12);
      const bass = mono(bn); const e = env(bn, 0.004, 0.18);
      for (let j = 0; j < bn; j++) bass[j] = (Math.sin(2 * Math.PI * f * j / SR) + 0.3 * Math.sin(4 * Math.PI * f * j / SR)) * e[j] * 0.28;
      add(bass, i * bar + q * beat / 2);
    }
  }
  const fade = N(Math.min(1.5, dur / 4));
  for (let i = 0; i < fade; i++) { L[n - 1 - i] *= i / fade; R[n - 1 - i] *= i / fade; }
  return norm2(reverb([L, R], 0.9, 0.08), 0.8).map((c) => c.slice(0, n)) as Stereo;
}

// ------------------------------------------------------------------ io + mixing
export function writeWav(file: string, [L, R]: Stereo) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
  return file;
}

export function sfxFile(dir: string, name: string) {
  const own = path.join(dir, `${name}.wav`);
  if (!fs.existsSync(own)) { if (!SFX[name]) throw new Error(`unknown sound ${name}`); seed = 7; writeWav(own, SFX[name]()); }
  return own;
}

function run(args: string[]) {
  return new Promise<void>((res, rej) => {
    const p = spawn(ffmpegPath(), ["-y", "-hide_banner", "-loglevel", "error", ...args]);
    let err = ""; p.stderr.on("data", (d) => (err += d));
    p.on("close", (c) => (c === 0 ? res() : rej(new Error(err || `ffmpeg ${c}`))));
  });
}

/** Music ducked under the voice, timed SFX, mastered to -14 LUFS, muxed onto the silent video. */
export async function finishReel(video: string, out: string, dur: number, work: string, opts: {
  mood?: string; musicFile?: string; cues?: { t: number; sfx: string; offset?: number }[]; voice?: { t: number; file: string }[];
}) {
  fs.mkdirSync(work, { recursive: true });
  const inputs: string[] = [], f: string[] = [], buses: string[] = [];
  let k = 0;
  const musicPath = opts.musicFile ?? (opts.mood ? writeWav(path.join(work, "music.wav"), music(dur + 0.5, opts.mood)) : undefined);
  if (musicPath) { inputs.push("-i", musicPath); f.push(`[${k}:a]atrim=0:${dur},afade=t=out:st=${Math.max(dur - 1.2, 0)}:d=1.2,volume=-14dB[mus]`); k++; }
  const vo: string[] = [];
  for (const v of opts.voice ?? []) { inputs.push("-i", v.file); const ms = Math.round(v.t * 1000); f.push(`[${k}:a]aresample=44100,adelay=${ms}|${ms},volume=2dB[v${vo.length}]`); vo.push(`[v${vo.length}]`); k++; }
  if (vo.length) {
    f.push(`${vo.join("")}amix=inputs=${vo.length}:normalize=0,apad=whole_dur=${dur}[vo]`);
    if (musicPath) { f.push("[vo]asplit=2[vo1][vo2]", "[mus][vo2]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[musd]"); buses.push("[musd]", "[vo1]"); }
    else buses.push("[vo]");
  } else if (musicPath) buses.push("[mus]");
  const sfx: string[] = [];
  const sdir = path.join(work, "sfx"); fs.mkdirSync(sdir, { recursive: true });
  for (const c of opts.cues ?? []) {
    const custom = c.sfx.startsWith("file:") ? c.sfx.slice(5) : "";
    if (custom ? !fs.existsSync(custom) : !SFX[c.sfx]) continue;
    inputs.push("-i", custom || sfxFile(sdir, c.sfx)); const ms = Math.max(0, Math.round((c.t + (c.offset ?? 0)) * 1000));
    f.push(`[${k}:a]adelay=${ms}|${ms},volume=-6dB[s${sfx.length}]`); sfx.push(`[s${sfx.length}]`); k++;
  }
  if (sfx.length) { f.push(`${sfx.join("")}amix=inputs=${sfx.length}:normalize=0[sfx]`); buses.push("[sfx]"); }
  if (!buses.length) { fs.copyFileSync(video, out); return out; }
  const mix = path.join(work, "mix.wav");
  f.push(`${buses.join("")}amix=inputs=${buses.length}:normalize=0,atrim=0:${dur},loudnorm=I=-14:TP=-1.0:LRA=9[out]`);
  await run([...inputs, "-filter_complex", f.join(";"), "-map", "[out]", "-ac", "2", "-ar", "44100", mix]);
  await run(["-i", video, "-i", mix, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]);
  return out;
}
