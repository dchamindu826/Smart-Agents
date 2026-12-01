// AI provider adapters: list available models and chat, returning token usage for cost tracking.
import type { ProviderConfig, ProviderKind } from "./types";

export interface ChatMsg { role: "user" | "assistant"; text: string; images?: string[] } // images = data URLs
export interface ChatReq {
  model: string;
  system: string;
  messages: ChatMsg[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  signal?: AbortSignal;
}
export interface ChatRes { text: string; input: number; output: number; truncated?: boolean }

export interface ProviderPreset { kind: ProviderKind; name: string; baseUrl?: string; keyHint: string; needsKey: boolean; docs: string }

export const PRESETS: ProviderPreset[] = [
  { kind: "gemini", name: "Gemini (Google)", keyHint: "AIza...", needsKey: true, docs: "https://aistudio.google.com/apikey" },
  { kind: "openai", name: "ChatGPT (OpenAI)", keyHint: "sk-...", needsKey: true, docs: "https://platform.openai.com/api-keys" },
  { kind: "anthropic", name: "Claude (Anthropic)", keyHint: "sk-ant-...", needsKey: true, docs: "https://console.anthropic.com/settings/keys" },
  { kind: "compatible", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", keyHint: "sk-or-...", needsKey: true, docs: "https://openrouter.ai/keys" },
  { kind: "compatible", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", keyHint: "gsk_...", needsKey: true, docs: "https://console.groq.com/keys" },
  { kind: "compatible", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", keyHint: "sk-...", needsKey: true, docs: "https://platform.deepseek.com" },
  { kind: "compatible", name: "Mistral", baseUrl: "https://api.mistral.ai/v1", keyHint: "...", needsKey: true, docs: "https://console.mistral.ai" },
  { kind: "compatible", name: "xAI (Grok)", baseUrl: "https://api.x.ai/v1", keyHint: "xai-...", needsKey: true, docs: "https://console.x.ai" },
  { kind: "compatible", name: "Ollama (local)", baseUrl: "http://localhost:11434/v1", keyHint: "(no key needed)", needsKey: false, docs: "https://ollama.com" },
  { kind: "compatible", name: "Custom (OpenAI-compatible)", baseUrl: "https://", keyHint: "key", needsKey: false, docs: "" },
  { kind: "demo", name: "Demo (offline, no key)", keyHint: "", needsKey: false, docs: "" },
];

async function jfetch(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), init.timeoutMs ?? 120000);
  const signal = init.signal ?? ctl.signal;
  try {
    const r = await fetch(url, { ...init, signal });
    const text = await r.text();
    let body: any;
    try { body = JSON.parse(text); } catch { body = { raw: text }; }
    if (!r.ok) {
      const msg = body?.error?.message || body?.error || body?.message || text.slice(0, 300);
      throw new Error(`${r.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`);
    }
    return body;
  } finally { clearTimeout(timer); }
}

// ------------------------------------------------------------------ models
export async function listModels(p: ProviderConfig): Promise<string[]> {
  switch (p.kind) {
    case "openai": {
      const b = await jfetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${p.apiKey}` } });
      return b.data.map((m: any) => m.id)
        .filter((id: string) => /^(gpt|o\d|chatgpt)/.test(id) && !/(audio|realtime|transcribe|tts|image|search|embedding|moderation)/.test(id))
        .sort();
    }
    case "anthropic": {
      const b = await jfetch("https://api.anthropic.com/v1/models?limit=100", {
        headers: { "x-api-key": p.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } });
      return b.data.map((m: any) => m.id);
    }
    case "gemini": {
      const b = await jfetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(p.apiKey)}`);
      return b.models.filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m: any) => String(m.name).replace(/^models\//, ""))
        .filter((id: string) => !/(embedding|aqa|imagen|tts|image-generation)/.test(id));
    }
    case "compatible": {
      const headers: Record<string, string> = p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {};
      const b = await jfetch(`${p.baseUrl!.replace(/\/$/, "")}/models`, { headers });
      return (b.data || b.models || []).map((m: any) => m.id || m.name).filter(Boolean).sort();
    }
    case "demo":
      return ["demo-fast", "demo-smart"];
  }
}

// ------------------------------------------------------------------ chat
function splitDataUrl(d: string) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(d);
  return m ? { mime: m[1], data: m[2] } : null;
}

/** chat() with retries for network errors, rate limits and overloaded servers. */
export async function chatWithRetry(p: ProviderConfig, req: ChatReq, tries = 3): Promise<ChatRes> {
  for (let i = 0; ; i++) {
    try { return await chat(p, req); }
    catch (e: any) {
      const msg = String(e?.message || e);
      const transient = /fetch failed|network|ECONN|ETIMEDOUT|socket|^(429|500|502|503|504|529):|overloaded/i.test(msg) && e?.name !== "AbortError";
      if (!transient || i >= tries - 1 || req.signal?.aborted) throw e;
      await sleep(1500 * 2 ** i, req.signal);
    }
  }
}

export async function chat(p: ProviderConfig, req: ChatReq): Promise<ChatRes> {
  const maxTokens = req.maxTokens ?? 4096;
  switch (p.kind) {
    case "openai":
    case "compatible": {
      const base = p.kind === "openai" ? "https://api.openai.com/v1" : p.baseUrl!.replace(/\/$/, "");
      const messages: any[] = [{ role: "system", content: req.system }];
      for (const m of req.messages) {
        if (m.images?.length && m.role === "user") {
          messages.push({ role: "user", content: [...m.images.map((u) => ({ type: "image_url", image_url: { url: u } })),
            { type: "text", text: m.text }] });
        } else messages.push({ role: m.role, content: m.text });
      }
      const body: any = { model: req.model, messages };
      if (/^(o\d|gpt-5)/.test(req.model)) body.max_completion_tokens = maxTokens;
      else { body.max_tokens = maxTokens; if (req.temperature != null) body.temperature = req.temperature; }
      if (req.json) body.response_format = { type: "json_object" };
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (p.apiKey) headers.Authorization = `Bearer ${p.apiKey}`;
      const b = await jfetch(`${base}/chat/completions`, { method: "POST", headers, body: JSON.stringify(body), signal: req.signal });
      return { text: b.choices?.[0]?.message?.content ?? "", input: b.usage?.prompt_tokens ?? 0, output: b.usage?.completion_tokens ?? 0,
        truncated: b.choices?.[0]?.finish_reason === "length" };
    }
    case "anthropic": {
      const messages = req.messages.map((m) => ({
        role: m.role,
        content: [...(m.images || []).map((u) => { const d = splitDataUrl(u)!; return { type: "image", source: { type: "base64", media_type: d.mime, data: d.data } }; }),
          { type: "text", text: m.text }],
      }));
      const b = await jfetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: req.signal,
        headers: { "x-api-key": p.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json",
          "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: req.model, max_tokens: maxTokens, system: req.system, messages,
          ...(req.temperature != null ? { temperature: req.temperature } : {}) }),
      });
      return { text: (b.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(""),
        input: b.usage?.input_tokens ?? 0, output: b.usage?.output_tokens ?? 0, truncated: b.stop_reason === "max_tokens" };
    }
    case "gemini": {
      const contents = req.messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [...(m.images || []).map((u) => { const d = splitDataUrl(u)!; return { inline_data: { mime_type: d.mime, data: d.data } }; }),
          { text: m.text }],
      }));
      const gen: any = { maxOutputTokens: maxTokens };
      if (req.temperature != null) gen.temperature = req.temperature;
      if (req.json) gen.responseMimeType = "application/json";
      const b = await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${req.model}:generateContent?key=${encodeURIComponent(p.apiKey)}`, {
        method: "POST", signal: req.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: req.system }] }, contents, generationConfig: gen }),
      });
      const text = (b.candidates?.[0]?.content?.parts || []).map((x: any) => x.text || "").join("");
      return { text, input: b.usageMetadata?.promptTokenCount ?? 0, output: b.usageMetadata?.candidatesTokenCount ?? 0,
        truncated: b.candidates?.[0]?.finishReason === "MAX_TOKENS" };
    }
    case "demo":
      return demoChat(req);
  }
}

// ------------------------------------------------------------------ demo provider (offline testing / showroom)
import { DEMO_POST, DEMO_REEL } from "./demo-designs";
const FENCE = "`".repeat(3);
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("aborted", "AbortError")); });
});

async function demoChat(req: ChatReq): Promise<ChatRes> {
  await sleep(700 + Math.random() * 900, req.signal);
  const last = req.messages[req.messages.length - 1]?.text || "";
  const me = /You are ([^,\n]+)/.exec(req.system)?.[1] ?? "Agent";
  const role = /, (?:the )?([^\n]+?) at /.exec(req.system)?.[1] ?? "team member";
  let text: string;
  if (req.json && /speak next/i.test(last)) {
    const ids = [...last.matchAll(/id=([a-z0-9]+)/g)].map((m) => m[1]);
    const spoken = (last.match(/SPOKEN:([^\n]*)/)?.[1] || "").split(",").map((s) => s.trim()).filter(Boolean);
    const next = ids.find((i) => !spoken.includes(i));
    text = JSON.stringify({ next: next ?? "DONE", why: "demo round-robin" });
  } else if (req.json && /lessons/i.test(last)) {
    const quoted = /USER FEEDBACK:\s*"([^"]+)"/.exec(last)?.[1] ?? "";
    text = JSON.stringify({ lessons: quoted ? [quoted.length > 140 ? quoted.slice(0, 140) + "..." : quoted] : [] });
  } else if (req.json && /verdict/i.test(last)) {
    text = JSON.stringify({ verdict: "approve", text: "Looks on-brief. Minor: tighten the headline before publishing." });
  } else if (req.json) {
    text = JSON.stringify({ actions: [{ type: "scroll", amount: 600, note: "look at recent posts" }], summary: "Demo plan" });
  } else if (/DESIGN ENGINE/.test(req.system) && /\[Tool result: (render_design|render_video|use_template|make_kinetic_video)\]/.test(last)) {
    const video = /render_video|Rendered video/.test(last);
    text = `Checked the render - hierarchy reads in one second, brand colours and contact are correct.\n` +
      `[[SUBMIT title="${video ? "LUMI reel - Still typing every reply?" : "LUMI post - Stop doing it by hand"}" type="${video ? "video" : "post"}"]]\n` +
      `${video ? "10s reel: hook, three benefits, end card with CTA. Music: hype. Sound effects synced." : "Feed post 1080x1350: bold hook, Sinhala support line, workflow visual, services, CTA with phone."}\n[[/SUBMIT]]`;
  } else if (/DESIGN ENGINE/.test(req.system) && !/\[Tool result/.test(last) && /(post|design|poster|artwork|video|reel|ad)\b/i.test(req.messages.map((m) => m.text).join(" ").slice(-1500))) {
    const roleLine = /^You are [^\n]*/.exec(req.system)?.[0] ?? "";
    const video = /(Video|Motion)/.test(roleLine) ? true : /Designer/.test(roleLine) ? false : /(video|reel|tiktok)/i.test(last);
    const recent = /Recently used templates[^:]*: ([^\n.]+)/.exec(req.system)?.[1] ?? "";
    const postT = ["cinematic-hero", "big-stat", "checklist", "split-editorial"].find((t) => !recent.includes(t)) ?? "cinematic-hero";
    const POST: Record<string, any> = {
      "cinematic-hero": { kicker: "AI automation", headline: "Stop doing it|*by hand.*", sub: "Inquiries answered, leads sorted and follow-ups sent - automatically.", cta: "Book a free demo" },
      "big-stat": { stat: "24/7", stat_label: "replies to every inquiry", headline: "Your business *never sleeps.*", chips: ["Facebook", "WhatsApp", "Website"], cta: "Get a free demo" },
      checklist: { kicker: "All in one place", headline: "Your busywork,|*automated.*", points: ["Auto replies", "Lead sorting", "Follow-ups on time", "Daily reports"], cta: "Book a demo" },
      "split-editorial": { kicker: "LUMI AI Solutions", headline: "Software that|*works for you.*", points: ["Custom software", "AI automations", "Smart chatbots"], cta: "Talk to us" } };
    text = `${video ? "Building the reel" : "Designing the post"} from a style template.\n` + FENCE + "tool\n" + JSON.stringify(video
      ? { tool: "make_kinetic_video", title: "LUMI reel - Still typing every reply?", palette: "lumi", music_mood: "hype", script: [
          { beat: "slam", text: "Okay." }, { beat: "slide", text: "No | way." }, { beat: "stretch", text: "Still typing every reply" },
          { beat: "question", text: "At midnight?" }, { beat: "glitch", text: "Leads | go cold." }, { beat: "whisper", text: "What if..." },
          { beat: "character", text: "I reply in *seconds*. Day and night." }, { beat: "checklist", text: "Automatically", items: ["Replies", "Leads", "Follow-ups"] },
          { beat: "timer", text: "Always on.", value: "24/7" }, { beat: "reveal", text: "Smart Reply", sub: "This is" }, { beat: "logo", text: "LUMI", sub: "By" },
          { beat: "cta", text: "Book a free demo", sub: "Limited slots" }, { beat: "flip", text: "Automate. Innovate. Elevate." }] }
      : { tool: "use_template", template: postT, title: "LUMI post - Stop doing it by hand", palette: postT === "big-stat" ? "ocean" : "lumi", slots: POST[postT] }) + "\n" + FENCE;
  } else {
    const topic = last.replace(/^\[[^\]]+\]:\s*/gm, "").split("\n").filter(Boolean).pop()?.slice(0, 90) ?? "";
    const ideas = [
      `As ${role}, here is my take on "${topic}": start with a clear goal, then a 3-step plan. I will draft the first version now.`,
      `Good point. From the ${role} side I suggest we keep it simple, test one idea this week and measure results.`,
      `I can handle my part. Draft is ready - sending it to the approval desk.\n[[SUBMIT title="Draft: ${topic.slice(0, 40)}" type="document"]]\nDraft content prepared by ${me} (demo mode).\n[[/SUBMIT]]`,
      `Summary from ${me}: everyone has a task, first drafts go to the approval desk, and I will follow up tomorrow.`,
    ];
    text = `(${me} - demo mode) ` + ideas[Math.floor(Math.random() * ideas.length)];
  }
  const input = Math.round((req.system.length + req.messages.reduce((a, m) => a + m.text.length, 0)) / 4);
  return { text, input, output: Math.round(text.length / 4) };
}

// ------------------------------------------------------------------ image generation + voice
export function imageModelFor(p: ProviderConfig): string | undefined {
  if (p.kind === "gemini") return p.models.find((m) => /image/.test(m) && !/imagen/.test(m)) ?? "gemini-2.5-flash-image";
  if (p.kind === "openai") return p.models.find((m) => /^gpt-image/.test(m)) ?? "gpt-image-1";
  return undefined;
}

/** Returns base64 PNG/JPEG bytes. */
export async function generateImage(p: ProviderConfig, prompt: string, aspect = "1:1", transparent = false): Promise<{ b64: string; mime: string }> {
  if (p.kind === "gemini") {
    const b = await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${imageModelFor(p)}:generateContent?key=${encodeURIComponent(p.apiKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, timeoutMs: 180000,
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: aspect } } }),
    });
    const part = (b.candidates?.[0]?.content?.parts || []).find((x: any) => x.inlineData || x.inline_data);
    if (!part) throw new Error("Gemini returned no image");
    const d = part.inlineData || part.inline_data;
    return { b64: d.data, mime: d.mimeType || d.mime_type || "image/png" };
  }
  if (p.kind === "openai") {
    const size = { "9:16": "1024x1536", "4:5": "1024x1536", "16:9": "1536x1024", "3:2": "1536x1024" }[aspect] ?? "1024x1024";
    const b = await jfetch("https://api.openai.com/v1/images/generations", {
      method: "POST", timeoutMs: 240000, headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.apiKey}` },
      body: JSON.stringify({ model: imageModelFor(p), prompt, size, quality: "high", ...(transparent ? { background: "transparent" } : {}) }),
    });
    return { b64: b.data[0].b64_json, mime: "image/png" };
  }
  throw new Error(`${p.name} cannot generate images - add a Gemini or OpenAI key`);
}

/** Text to speech. Returns base64 audio + mime (wav or mp3). */
export async function textToSpeech(p: ProviderConfig, text: string, style = "", voice?: string, wav = false): Promise<{ b64: string; mime: string }> {
  if (p.kind === "openai") {
    const r = await fetch("https://api.openai.com/v1/audio/speech", { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.apiKey}` },
      body: JSON.stringify({ model: p.models.find((m) => /tts/.test(m)) ?? "gpt-4o-mini-tts", voice: voice || "ash", input: text, response_format: wav ? "wav" : "mp3",
        instructions: style || "Energetic, friendly social media ad voice-over." }) });
    if (!r.ok) throw new Error(`TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return { b64: Buffer.from(await r.arrayBuffer()).toString("base64"), mime: wav ? "audio/wav" : "audio/mpeg" };
  }
  if (p.kind === "gemini") {
    const model = p.models.find((m) => /tts/.test(m)) ?? "gemini-2.5-flash-preview-tts";
    const b = await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(p.apiKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: style ? `${style}: ${text}` : text }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice || "Puck" } } } } }),
    });
    return { b64: b.candidates[0].content.parts[0].inlineData.data, mime: "audio/L16;rate=24000" };
  }
  throw new Error(`${p.name} has no voice model - add an OpenAI or Gemini key`);
}

// ------------------------------------------------------------------ voices
export const GEMINI_VOICES: [string, string][] = [["Zephyr", "Bright"], ["Puck", "Upbeat"], ["Charon", "Informative"], ["Kore", "Firm"], ["Fenrir", "Excitable"],
  ["Leda", "Youthful"], ["Orus", "Firm"], ["Aoede", "Breezy"], ["Callirrhoe", "Easy-going"], ["Autonoe", "Bright"], ["Enceladus", "Breathy"], ["Iapetus", "Clear"],
  ["Umbriel", "Easy-going"], ["Algieba", "Smooth"], ["Despina", "Smooth"], ["Erinome", "Clear"], ["Algenib", "Gravelly"], ["Rasalgethi", "Informative"],
  ["Laomedeia", "Upbeat"], ["Achernar", "Soft"], ["Alnilam", "Firm"], ["Schedar", "Even"], ["Gacrux", "Mature"], ["Pulcherrima", "Forward"], ["Achird", "Friendly"],
  ["Zubenelgenubi", "Casual"], ["Vindemiatrix", "Gentle"], ["Sadachbia", "Lively"], ["Sadaltager", "Knowledgeable"], ["Sulafat", "Warm"]];
export const OPENAI_VOICES = ["alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse"];

/** Wrap raw 16-bit PCM (Gemini TTS) in a WAV header so it can be played or mixed. */
export function pcm16ToWav(b64: string, rate = 24000): Uint8Array {
  const pcm = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const out = new Uint8Array(44 + pcm.length); const v = new DataView(out.buffer);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length, true);
  out.set(pcm, 44); return out;
}

// ------------------------------------------------------------------ media understanding
export const MEDIA_BRIEF_PROMPT = `You are a senior creative director. Study this reference so a team can recreate its STYLE for a different brand.
Return a STYLE BRIEF with these sections (short, concrete, no filler):
1. WHAT IT IS - format, length, aspect ratio, purpose, target audience.
2. SCRIPT - the voice-over / on-screen words with timestamps [mm:ss].
3. STRUCTURE - the beats (hook, problem, turn, proof, CTA) with times.
4. PACING - average shot length, total cuts, where it speeds up or slows down.
5. LOOK - colour palette (hex), backgrounds, typography (weight, width, case, size), layout habits.
6. MOTION - every technique used (slams, smears/motion blur, glitch, stretch, camera shake/zoom, light streaks, UI mockups, 3D, transitions).
7. SOUND - voice (gender, energy, pace), sound effects per cut, music style and BPM feel.
8. RECIPE - numbered steps to recreate this style for our brand with our tools.`;

const geminiTextModel = (p: ProviderConfig) =>
  p.models.find((m) => /gemini-[\d.]+-(flash|pro)/.test(m) && !/(tts|image|embed|live|audio|lite)/.test(m)) ?? "gemini-2.5-flash";

/** Upload a video/audio file to Gemini (Files API) and ask for a style brief. */
export async function geminiMediaBrief(p: ProviderConfig, bytes: Uint8Array, mime: string, prompt = MEDIA_BRIEF_PROMPT) {
  const key = encodeURIComponent(p.apiKey);
  const start = await fetch(`https://generativelanguage.googleapis.com/upload/v1beta/files?key=${key}`, { method: "POST",
    headers: { "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(bytes.length),
      "X-Goog-Upload-Header-Content-Type": mime, "Content-Type": "application/json" }, body: JSON.stringify({ file: { display_name: "reference" } }) });
  const url = start.headers.get("x-goog-upload-url");
  if (!start.ok || !url) throw new Error(`Gemini upload ${start.status}: ${(await start.text()).slice(0, 200)}`);
  const up = await fetch(url, { method: "POST", headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: bytes as any });
  let file = (await up.json()).file;
  for (let i = 0; i < 60 && file?.state === "PROCESSING"; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    file = await jfetch(`https://generativelanguage.googleapis.com/v1beta/${file.name}?key=${key}`, {});
  }
  if (file?.state !== "ACTIVE") throw new Error(`Gemini could not process the file (${file?.state ?? "no file"})`);
  const model = geminiTextModel(p);
  const b = await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, { method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ file_data: { mime_type: mime, file_uri: file.uri } }, { text: prompt }] }] }) });
  const u = b.usageMetadata ?? {};
  return { text: (b.candidates?.[0]?.content?.parts ?? []).map((x: any) => x.text ?? "").join("").trim(), model,
    input: u.promptTokenCount ?? 0, output: u.candidatesTokenCount ?? 0 };
}

/** OpenAI transcription with segment timestamps (fallback when there is no Gemini key). */
export async function transcribe(p: ProviderConfig, bytes: Uint8Array, name = "audio.mp3") {
  const fd = new FormData();
  fd.append("file", new Blob([bytes as any], { type: "audio/mpeg" }), name);
  fd.append("model", "whisper-1"); fd.append("response_format", "verbose_json"); fd.append("timestamp_granularities[]", "segment");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${p.apiKey}` }, body: fd });
  if (!r.ok) throw new Error(`Transcription ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const mmss = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  return (j.segments ?? []).map((s: any) => `[${mmss(s.start)}] ${String(s.text).trim()}`).join("\n") || String(j.text ?? "");
}
