# Smart Agents — your AI workforce
A LUMI AI Solutions product. Desktop app (Windows / macOS / Linux) built with Electron + React + TypeScript.

## New in v1.1.0
- **Agents study references**: attach a video to a chat and the agents watch it first (Gemini video understanding, or frames +
  transcript) and post a style brief (script, pacing, colours, motion, sound, recipe) the whole team works from. Reference posts too.
- **Voice Studio** (Setup): all Gemini (AI Studio) and OpenAI voices with preview, style direction, Sinhala via Gemini (preview).
- **Kinetic reels** (`core/kinetic.ts`, tool `make_kinetic_video`): voice-synced beat-per-line motion video with 19 beat types
  (slam, slide, stack, flip, stretch, question, stamp, glitch, whisper, prompt, checklist, timer, reveal, logo, cta, grid, footage,
  character, endcard), motion-blur smears, glitch, camera shake, colour flips, lip-synced mascot, sound cues and music ducking.
- **Asset hunters**: `find_sound` (Openverse sound effects and music, no key) and `find_footage` (Pexels clips, free key in Setup).
- Test the reel engine offline: `scripts/kinetic-test.ts`.

## New in v1.0.2
- **Style templates** (`core/templates.ts`): 7 post layouts (cinematic-hero, split-editorial, big-stat, before-after, offer-burst,
  minimal-luxury, checklist) and 3 reel layouts (kinetic-promo, stat-reel, before-after-reel), 7 palettes. Layout, fonts and motion are
  locked; agents only fill text slots and images through the new `use_template` tool. Slot lengths are checked before rendering,
  Sinhala text switches to Gemunu Libre automatically, and agents are told which templates were used recently so posts stay varied.
- Preview every template: `scripts/template-preview.ts`.

## New in v1.0.1
- **Agent tools.** Agents call real tools: `web_search`, `read_page`, `image_search`, `download_image`, `generate_image` (Gemini / OpenAI, transparent PNG), `render_design` (HTML -> PNG with QA) and `render_video` (HTML -> MP4 with music, synced sound effects, captions and voice-over, -14 LUFS).
- **Live Studio window.** Opens on its own when a designer starts. It shows assets being gathered, then replays the build layer by layer with the agent's cursor, selection boxes and reviewer pins. Videos open in a timeline editor (video, SFX, music, voice tracks). There is a Record button for marketing clips (saved to Videos/Smart Agents).
- **Meeting window.** A large speaker stage with the talking agent, seats, live transcript, controls and recording.
- **Team discipline.** Only the lead summarises. Creative work cannot be submitted or approved without a rendered file, and reviewers see the actual image.
- **New "Aurora glass" UI** and a Studio gallery page.
- **Publishing.** Approved work publishes straight to a Facebook Page (photo/video) or TikTok (video) from the Approval Desk. Tokens are set in Setup > Publishing.

## What's inside (v1.0)
| Section | What it does |
|---|---|
| **Splash** | Animated logo, "Powered by LUMI AI Solutions" |
| **Office (Home)** | Live 2D office. Agents sit at desks, walk to the meeting room when a team meeting runs, show thinking/talking bubbles, go to the approval desk when reviewing. Driven only by real engine events. KPIs, activity feed, teams, pending approvals. |
| **Chat** | 1:1 chats and team meetings. Pause / Resume / Skip current speaker / Stop. Add or remove members mid-conversation. File and image attachments. |
| **Approval Desk** | Kanban: waiting → changes requested → approved → published/done. Manager agents pre-review work. "Request changes" sends the correction back; the agent revises **and remembers the lesson**. Access requests and browser action plans also wait here. |
| **Browser** | Facebook, Instagram, TikTok, YouTube (+ any site) inside the app with persistent logins. Agents can *study* a page (text + screenshot). To *operate*, an agent needs approved access, then proposes a step-by-step plan that runs only after you approve it. |
| **Staff** | Hire agents: name, role, DP, personality, AI provider + model (from the auto-fetched list), creativity, skills, manager flag. **Memory tab** shows/edit/deletes everything they learned. |
| **Teams** | Name, description, logo, members, lead, meeting style (lead directs / round table), max turns. |
| **Skills** | 15 built-in skills (social media, post design, video editing, copywriting, software dev, debugging, code review, Q&A, cybersecurity, project planning, research, data analysis, HR, SEO, browser ops). Create your own: instructions + knowledge files + code snippets. |
| **Business** | Profile, logo, phones, emails, websites, address + knowledge sections by category (Marketing, Social Media, Development, Project Planning, custom...) with attachments. Every agent reads it. |
| **Usage & Cost** | Today / 7 days / 30 days / this month / all / custom range, filter by provider and agent. Area, bar and pie charts; per-model table. Costs use **your** prices per model. |
| **Setup** | Add Gemini, ChatGPT (OpenAI), Claude (Anthropic), OpenRouter, Groq, DeepSeek, Mistral, xAI, Ollama (local) or any OpenAI-compatible API. Saving a key **auto-loads the available models**; set the default model and your price per 1M input/output tokens. |
| **Account** | Your name, photo, role and description (agents read it). Dark / light theme. |

### How agents learn (long-term memory)
- Corrections in chat ("don't...", "never...", "wrong...", "epa...", "waradi...", "mathaka thiyaganna...") trigger a lesson extraction; the lesson is saved to the right agent(s) and injected into every future prompt.
- "Request changes" on the Approval Desk is always treated as a lesson.
- Agents can save facts themselves with `[[REMEMBER]]`. You can add/edit/delete memories in Staff → Memory.

### Agent workplace protocol (built into every agent)
- `[[SUBMIT title="..." type="post|video|code|document|plan"]] ... [[/SUBMIT]]` → Approval Desk
- `[[REQUEST_ACCESS site="facebook" goal="..."]]` → access request
- `[[REMEMBER]] ... [[/REMEMBER]]` → long-term memory

## Run and build
```bash
npm install
npm run dev          # development (Vite + Electron, hot reload)
npm run build        # type-check + build
npm start            # run the built app
npm run dist:win     # Windows installer (run this on Windows) -> release/Smart Agents Setup 1.0.1.exe
npm run dist:mac     # macOS .dmg (run on a Mac)
npm run preview:web  # the same UI in a browser (data in localStorage, browser hub disabled)
```
A demo provider (offline, no key) and a demo Social Media Team are included so the app works on first launch.

## Architecture
```
core/        engine shared by desktop and web preview (no Electron imports)
  types.ts      data model
  providers.ts  Gemini / OpenAI / Anthropic / OpenAI-compatible / demo: list models + chat + token usage
  engine.ts     agents, prompts, team orchestration, memory, approvals, browser planning, usage, office state
  store.ts      persistence (JSON, debounced, migrations)  · seed.ts  built-in skills + demo team
electron/    main process (windows, splash, IPC whitelist, webview hardening, key encryption) + preload bridge
src/         React UI (pages/, ui.tsx, core.tsx state, styles.css design system with dark/light themes)
brand/       Smart Agents logo files (SVG/PNG/ICO)
scripts/     engine / provider / end-to-end tests (Playwright drives the real Electron app)
```
Data lives in the OS user-data folder (`smart-agents-data.json`). API keys are encrypted with the OS keychain
(Windows DPAPI / macOS Keychain) and never sent to the UI (masked).

## Tests
```bash
npx esbuild scripts/engine-test.ts --bundle --platform=node --outfile=/tmp/e.js && node /tmp/e.js
npx esbuild scripts/providers-test.ts --bundle --platform=node --outfile=/tmp/p.js && node /tmp/p.js
npm run build && node scripts/e2e.mjs shots        # needs a display (xvfb-run on Linux)
node scripts/e2e-101.mjs shots101                   # tools, Studio + Meeting windows, real PNG/MP4
```

## Next (roadmap)
1. YouTube and Instagram publishing; scheduled posts.
2. Streaming replies, tool-calling (web search, files), scheduled tasks for agents.
3. Licence activation, auto-update, team sync (cloud workspace for multiple directors).
4. Sinhala UI language option.
