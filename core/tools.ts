// Agent tools: a provider-agnostic protocol (works with Gemini, OpenAI, Claude and any chat model).
// An agent calls tools by writing fenced ```tool blocks with JSON; the engine runs them and replies with results.

export interface ToolCall { tool: string; args: Record<string, any> }

export interface ImageHit { id: string; url: string; thumb: string; source: string; author?: string; license?: string; w?: number; h?: number }
export interface SavedFile { path: string; rel: string; preview?: string }
export interface RenderOut { png: string; preview: string; issues: any[]; outline: any[] }
export interface VideoOut { mp4: string; frames: string[]; sheet: string; cues: any[] }

/** Implemented by the desktop app (Electron main). The web preview implements only what a browser can do. */
export interface ToolHost {
  webSearch(query: string): Promise<{ title: string; url: string; snippet: string }[]>;
  readPage(url: string): Promise<string>;
  imageSearch(query: string, orientation?: string): Promise<ImageHit[]>;
  contactSheet(items: ImageHit[]): Promise<string>;
  download(url: string, jobId: string, name: string): Promise<SavedFile>;
  saveBase64(b64: string, mime: string, jobId: string, name: string): Promise<SavedFile>;
  renderDesign(jobId: string, html: string, w: number, h: number, platform: string | undefined, name: string): Promise<RenderOut>;
  renderVideo(jobId: string, html: string, w: number, h: number, duration: number, name: string,
    opts: { mood?: string; voice?: { t: number; b64: string; mime: string }[]; captions?: any[]; musicFile?: string }): Promise<VideoOut>;
  readFile(path: string): Promise<Uint8Array>;
  /** contact sheet of evenly spaced frames + extracted mono audio (mp3) for media understanding */
  audioSearch(query: string, kind: "sfx" | "music"): Promise<{ id: string; url: string; title: string; seconds: number; license: string; author?: string }[]>;
  footageSearch(query: string, orientation: string, key: string): Promise<(ImageHit & { seconds: number })[]>;
  getFont(family: string, jobId: string): Promise<{ css: string; files: string[] }>;
  analyzeMedia(path: string): Promise<{ sheet?: string; duration: number; audio?: string; frames: number }>;
  previewDocument(jobId: string, html: string, w: number, h: number): Promise<string>;
}

export const TOOL_GUIDE = `TOOLS - you can act, not just talk. To use a tool, write a block exactly like this (JSON inside):
\`\`\`tool
{"tool": "web_search", "query": "best performing AI automation ads Sri Lanka 2026"}
\`\`\`
You may write several tool blocks in one reply. After your tool blocks STOP and wait - the results come back to you.
When you are finished, reply normally with NO tool blocks.

Available tools:
- web_search {query} - search the web (Google-like results with links).
- read_page {url} - read the text of a web page.
- image_search {query, orientation: "portrait"|"landscape"|"square"} - find free-licence photos; you get a numbered contact sheet to look at.
- download_image {id or url, name} - save an image into the project; returns a path like "assets/name.jpg" to use in designs.
- generate_image {prompt, aspect: "1:1"|"4:5"|"9:16"|"16:9", name, transparent: true|false} - create an original image with AI
  (photoreal scenes, 3D objects, characters, textures). Write rich prompts: subject, style, lighting, lens, colours, mood. No text in images.
- use_template {template, title, slots: {...}, images: {key: "assets/name.png"}, palette} - BEST QUALITY. Fill a designer-made
  locked layout (posts AND videos). Renders the PNG/MP4 for you with QA, music and sound effects. See STYLE TEMPLATES.
- make_kinetic_video {title, script: [{beat, text, sub?, value?, items?, src?, bg?, sfx?}], palette, music_mood | music: "assets/x.mp3", voice: true}
  - BEST FOR REELS. Voice-synced kinetic motion video (see KINETIC VIDEO). Voice-over, lip-sync, sound effects, music and render are automatic.
- get_font {family} - download any Google Font (e.g. "Bebas Neue", "Syne", "Space Grotesk") into the project; it is loaded in your designs automatically.
- find_sound {query, kind: "sfx"|"music", name} - find free (CC) sound effects or music; the best match is saved as assets/name.mp3.
- find_footage {query, orientation: "portrait"|"landscape", name} - find free stock video clips (Pexels); best match saved as assets/name.mp4.
- render_design {title, width, height, platform: "facebook_feed"|"tiktok"|"reels", html} - build a real PNG from your HTML/CSS design.
  You SEE the result and get automatic QA (overlaps, cut-off text, safe zones). Iterate until it is excellent.
- render_video {title, width, height, duration, platform, music_mood: "upbeat"|"inspire"|"dark"|"hype", voiceover: [{t, text, style?}], html}
  - build a real MP4 from an animated HTML/CSS design (CSS @keyframes with delays; data-sfx="whoosh|pop|impact|riser|chime|..." on
  elements adds synced sound effects; <div class="captions"></div> shows voice-over captions). You get key frames to check.

Rules: never paste HTML/SVG code as a "final design" in chat - render it. Never claim something is done before a tool produced it.`;

export const DESIGN_GUIDE = `DESIGN ENGINE (for render_design / render_video):
Write the INNER HTML of a fixed canvas (width x height px). Include your own <style>. Position with class "abs" + left/top/width in px.
Use files from the project as src="assets/name.png". The business logo is available as src="assets/logo.png" when uploaded.
Fonts available: Poppins, Montserrat, Outfit, Oswald, Anton, Bebas Neue, Archivo Black; Sinhala: Gemunu Libre (best for bold
headlines), Yaldevi, Abhaya Libre, Noto Sans Sinhala, Noto Serif Sinhala.
Kit classes: .grad-text (--grad), .stroke, .halftone, .grid-bg, .grain, .vignette, .card, .glass, .neon-border, .check, .pill, .cutout, .glow, .text-glow.
Kit attributes: data-extrude="depth,#color,angle" (3D text), data-network="nodes,#color,seed" (plexus lines), data-counter="from,to,start,dur".
REFERENCES: if the director shares a reference post or image, first note its layout, type, colours, imagery and hierarchy in 3 short
lines, then pick the closest STYLE TEMPLATE and palette (or rebuild the structure with render_design). Match the style; never copy their logo or words.
If a REFERENCE ANALYSIS is in the chat, it is your brief: match its pacing, structure, motion and sound.
Use render_design / render_video (free HTML) ONLY when the director asks for a custom layout no template covers.
QUALITY BAR: one strong idea; clear hierarchy (hook > visual > support > CTA > brand); max 2 font families; real imagery
(photos or generated images) instead of emoji or clip-art; depth (light, shadow, texture); generous margins; no text overlaps;
mobile-readable sizes (headline 80px+ on 1080 wide); finish with subtle grain and vignette.`;

/** Find ```tool blocks (also tolerates ```json blocks that contain "tool"). */
export function parseToolCalls(text: string): ToolCall[] {
  const calls: ToolCall[] = [];
  const re = /```(?:tool|json)?\s*\n?([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const body = m[1].trim();
    if (!body.startsWith("{") || !/"tool"\s*:/.test(body)) continue;
    try {
      const obj = JSON.parse(body);
      const { tool, ...args } = obj;
      calls.push({ tool, args: obj.args ?? args });
    } catch { calls.push({ tool: "__invalid__", args: { raw: body.slice(0, 200) } }); }
  }
  return calls;
}

/** True when a reply was cut inside a tool block (unterminated fence). */
export function hasOpenToolBlock(text: string) {
  const opens = (text.match(/```tool/g) || []).length;
  const fences = (text.match(/```/g) || []).length;
  return opens > 0 && fences % 2 === 1;
}

import { BEATS } from "./kinetic";
export const KINETIC_GUIDE = `KINETIC VIDEO (make_kinetic_video) - how agency reels are made:
One script line = one beat on screen, spoken by the voice-over. Write 12-22 lines for 20-35s. 1-6 words per line, spoken naturally.
Structure: HOOK (first 2s, a jolt) > PAIN (2-4 quick beats) > TURN (whisper) > SOLUTION (prompt/checklist/timer proof) > REVEAL (product) > LOGO > CTA.
Beats:
${BEATS.map(([b, d]) => `- ${b}: ${d}`).join("\n")}
Pacing: keep lines SHORT (2-5 words). Long lines are cut into several beats automatically. Optional font: "Google Font name" for headlines.
Line fields: beat, text (*word* = accent colour, | = line break), sub (small line), value (timer/prompt), items (checklist), src (assets/... for
footage/character), bg ("dark"|"light"|"accent", optional - beats rotate colours automatically), sfx (a built-in sound or assets/x.mp3), say (spoken text if different).
Vary the beats - never the same beat twice in a row. Use "character" for a friendly mascot moment (or src: an image you generated of a character).
Palettes: lumi, ocean, gold, sunset, mint, crimson, or {"a1":"#hex","a2":"#hex","bg":"#hex"}.`;
