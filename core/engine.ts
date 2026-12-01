// The Smart Agents engine: agents, teams, memory, approvals, usage and the live office state.
// Environment-agnostic: runs in the Electron main process and in the browser preview.
import { chatWithRetry, generateImage, geminiMediaBrief, imageModelFor, listModels, MEDIA_BRIEF_PROMPT, pcm16ToWav, textToSpeech, transcribe, type ChatMsg, type ChatReq } from "./providers";
import { buildTemplate, checkSlots, PALETTES, templateById, templateGuide } from "./templates";
import { addEnvelope, audioSeconds, BEATS, buildKinetic, estimateDuration, normaliseEnvelope, plainSay, scheduleBeats, splitLong, type KLine } from "./kinetic";
import { DESIGN_GUIDE, KINETIC_GUIDE, TOOL_GUIDE, hasOpenToolBlock, parseToolCalls, type ToolCall, type ToolHost } from "./tools";
import { Store } from "./store";
import {
  uid, type Agent, type ApprovalItem, type Attachment, type BrowserAction, type Conversation, type CoreEvent, type DB,
  type Memory, type Message, type OfficeState, type OfficeStatus, type ProviderConfig, type StudioJob, type StudioStep, type Team,
} from "./types";

const FEEDBACK_RE = /\b(don'?t|do not|never|always|wrong|incorrect|mistake|remember|instead|prefer|stop doing|make sure|not like|too (long|short|formal))\b|\b(epa|epaa|waradi|wardi|mathaka|hari na|ona na|nemei|nathuwa|karanna epa)\b/i;
const MAX_HISTORY = 40;
const ATTACH_TEXT_LIMIT = 12000;
const MASK = "••••";

interface Run { abort?: AbortController; paused: boolean; stop: boolean; skip: boolean; again: boolean; wake?: () => void }

export class Engine {
  office: Record<string, OfficeStatus> = {};
  private runs = new Map<string, Run>();

  constructor(public store: Store, private emit: (e: CoreEvent) => void, public host?: ToolHost) {}

  get db(): DB { return this.store.db; }
  private changed() { this.store.save(); this.emit({ type: "db" }); }

  // ================================================================ snapshot / generic CRUD
  snapshot(): DB {
    const db = this.db;
    return { ...db, providers: db.providers.map((p) => ({ ...p, apiKey: p.apiKey ? MASK + p.apiKey.slice(-4) : "" })) };
  }

  upsert(collection: "agents" | "teams" | "skills" | "sites" | "memories", item: any) {
    const list = this.db[collection] as any[];
    if (!item.id) item.id = uid();
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = { ...list[i], ...item }; else list.push(item);
    if (collection === "agents" && i < 0) this.log(item.id, `${item.name} joined the company as ${item.role}`);
    this.changed();
    return item;
  }

  remove(collection: "agents" | "teams" | "skills" | "sites" | "memories" | "conversations" | "approvals", id: string) {
    (this.db as any)[collection] = (this.db[collection] as any[]).filter((x) => x.id !== id);
    if (collection === "agents") {
      for (const t of this.db.teams) t.memberIds = t.memberIds.filter((m) => m !== id);
      this.db.memories = this.db.memories.filter((m) => m.agentId !== id);
    }
    if (collection === "skills") for (const a of this.db.agents) a.skillIds = a.skillIds.filter((s) => s !== id);
    this.changed();
  }

  updateSettings(patch: Partial<DB["settings"]>) { Object.assign(this.db.settings, patch); this.changed(); }
  updateUser(patch: Partial<DB["user"]>) { Object.assign(this.db.user, patch); this.changed(); }
  updateBusiness(patch: Partial<DB["business"]>) { Object.assign(this.db.business, patch); this.changed(); }
  setPrice(model: string, input: number, output: number) { this.db.settings.prices[model] = { input, output }; this.changed(); }

  // ================================================================ providers
  async saveProvider(cfg: ProviderConfig) {
    const existing = this.db.providers.find((p) => p.id === cfg.id);
    if (existing && cfg.apiKey?.startsWith(MASK)) cfg.apiKey = existing.apiKey;
    if (!cfg.id) cfg.id = uid();
    if (existing) Object.assign(existing, cfg); else this.db.providers.push({ ...cfg, models: cfg.models || [] });
    this.changed();
    return this.refreshModels(cfg.id);
  }

  async refreshModels(id: string) {
    const p = this.db.providers.find((x) => x.id === id)!;
    try {
      p.models = await listModels(p);
      if (!p.defaultModel || !p.models.includes(p.defaultModel)) p.defaultModel = p.models[0];
      p.lastCheck = { ok: true, message: `${p.models.length} models available`, ts: Date.now() };
    } catch (e: any) {
      p.lastCheck = { ok: false, message: String(e.message || e), ts: Date.now() };
    }
    this.changed();
    return p.lastCheck;
  }

  removeProvider(id: string) { this.db.providers = this.db.providers.filter((p) => p.id !== id); this.changed(); }

  // ================================================================ model calls + usage
  private async call(agent: Agent | undefined, req: Omit<ChatReq, "model">, purpose: any, convId?: string,
    override?: { providerId: string; model: string }) {
    const providerId = override?.providerId ?? agent?.providerId;
    const p = this.db.providers.find((x) => x.id === providerId && x.enabled);
    if (!p) throw new Error(`${agent?.name ?? "Agent"} has no working AI provider - choose one in Staff settings`);
    const model = override?.model ?? agent?.model ?? p.defaultModel ?? p.models[0];
    const res = await chatWithRetry(p, { ...req, model });
    const price = this.db.settings.prices[model] ?? { input: 0, output: 0 };
    this.db.usage.push({ id: uid(), ts: Date.now(), providerId: p.id, providerKind: p.kind, model, agentId: agent?.id, convId,
      purpose, input: res.input, output: res.output, cost: (res.input * price.input + res.output * price.output) / 1e6 });
    return { ...res, providerId: p.id, model };
  }

  // ================================================================ prompts
  private businessBlock(): string {
    const b = this.db.business;
    if (!b.name && !b.description && !b.sections.some((s) => s.content)) return "";
    const lines = [`Name: ${b.name}`, b.tagline && `Tagline: ${b.tagline}`, b.description && `About: ${b.description}`,
      b.phones.length && `Phones: ${b.phones.join(", ")}`, b.emails.length && `Emails: ${b.emails.join(", ")}`,
      b.websites.length && `Websites: ${b.websites.join(", ")}`, b.address && `Address: ${b.address}`].filter(Boolean);
    const secs = b.sections.filter((s) => s.content || s.attachments.length).map((s) =>
      `### ${s.category}: ${s.title}\n${s.content}${attachText(s.attachments)}`);
    return `ABOUT THE BUSINESS (use these facts exactly; never invent prices, numbers or offers):\n${lines.join("\n")}\n${secs.join("\n\n")}`;
  }

  private skillsBlock(agent: Agent): string {
    const skills = this.db.skills.filter((s) => agent.skillIds.includes(s.id));
    if (!skills.length) return "";
    return "YOUR SKILLS (follow these methods):\n" + skills.map((s) =>
      `## ${s.name}\n${s.prompt}${attachText(s.attachments)}` +
      s.code.map((c) => `\n${c.title} (${c.language}):\n\`\`\`${c.language}\n${c.code}\n\`\`\``).join("")).join("\n\n");
  }

  private memoryBlock(agent: Agent): string {
    const mem = this.db.memories.filter((m) => m.agentId === agent.id).slice(-80);
    if (!mem.length) return "";
    return "LONG-TERM MEMORY - lessons and rules from the directors. ALWAYS follow them; they override your defaults:\n" +
      mem.map((m) => `- (${m.kind}) ${m.text}`).join("\n");
  }

  isCreative(agent: Agent) {
    return agent.skillIds.some((s) => ["post-design", "video-editing"].includes(s)) || /design|video|editor|creative|motion|art/i.test(agent.role);
  }

  systemPrompt(agent: Agent, conv?: Conversation, extra = ""): string {
    const u = this.db.user;
    const team = conv?.kind === "team" ? this.db.teams.find((t) => t.id === conv.teamId) : undefined;
    const members = conv?.kind === "team" ? conv.participantIds.map((id) => this.agent(id)).filter(Boolean) as Agent[] : [];
    const company = this.db.business.name || "our company";
    return [
      `You are ${agent.name}, the ${agent.role} at ${company}. You are an AI agent in the Smart Agents workforce.`,
      agent.instructions && `How you work: ${agent.instructions}`,
      `You report to ${u.name || "the Director"} (${u.role || "Director"}). ${u.description || ""}`,
      this.businessBlock(),
      this.skillsBlock(agent),
      this.memoryBlock(agent),
      team && `TEAM ROOM: "${team.name}" - ${team.description}\nMembers: ${members.map((m) => `${m.name} (${m.role})`).join(", ")}.` +
        `\nSpeak only as yourself, keep it short (under 150 words unless delivering work), address teammates by name, ` +
        `do not repeat what others said, and move the work forward.`,
      TOOL_GUIDE,
      this.isCreative(agent) && DESIGN_GUIDE,
      this.isCreative(agent) && templateGuide(),
      this.isCreative(agent) && KINETIC_GUIDE,
      this.isCreative(agent) && this.recentTemplates() &&
        `Recently used templates (pick a DIFFERENT one unless asked): ${this.recentTemplates()}.`,
      team && conv && this.leadOf(conv, team)?.id !== agent.id &&
        "You are NOT the team lead: never write summaries, wrap-ups or next-step lists. Do your part only.",
      `WORKPLACE PROTOCOL:
- Finished work that the directors must check (posts, scripts, code, plans): wrap it as
  [[SUBMIT title="short title" type="post|video|code|document|plan"]] ...the work... [[/SUBMIT]]
  It goes to the Approval Desk. Nothing is published or executed without approval.
- To operate a website/social account in the browser, ask first: [[REQUEST_ACCESS site="facebook" goal="what you want to do"]]
- To save something important for the long term: [[REMEMBER]] the fact [[/REMEMBER]]
- Never claim you did something you have not done. Ask the directors when unsure.
- Designs and videos must be RENDERED with the tools before you SUBMIT them; the rendered file is attached automatically.
- Reviewers judge only what they can see in the rendered images. No rendered output = request changes.
- No greetings, no flattery, no filler. Deliver the work, keep discussion short.
- Reply in the language the director uses (Sinhala, Singlish or English).`,
      extra,
    ].filter(Boolean).join("\n\n");
  }

  private history(agent: Agent, conv: Conversation): ChatMsg[] {
    const team = conv.kind === "team";
    const out: ChatMsg[] = [];
    for (const m of conv.messages.slice(-MAX_HISTORY)) {
      if (m.status === "skipped") continue;
      if (m.role === "agent" && m.status === "tool-call" && m.agentId !== agent.id) continue; // others' tool chatter
      let role: ChatMsg["role"] = "user";
      let text = m.text;
      if (m.role === "tool") {
        if (m.agentId === agent.id) text = `[Tool result: ${m.tool}]\n${m.text}`;
        else if (["render_design", "render_video", "use_template", "make_kinetic_video"].includes(m.tool!)) text = `[${this.agent(m.agentId!)?.name} rendered] ${m.text}`;
        else continue;
      } else if (m.role === "agent" && m.agentId === agent.id) role = "assistant";
      else if (m.role === "agent") { const a = this.agent(m.agentId!); text = `[${a?.name ?? "Agent"} - ${a?.role ?? ""}]: ${text}`; }
      else if (m.role === "user") text = (team ? `[${this.db.user.name || "Director"} - Director]: ` : "") + text + attachText(m.attachments || []);
      else text = `[System]: ${text}`;
      const images = (m.attachments || []).filter((a) => a.dataUrl && a.mime.startsWith("image/")).map((a) => a.dataUrl!);
      const prev = out[out.length - 1];
      if (prev && prev.role === role) { prev.text += "\n\n" + text; if (images.length) prev.images = [...(prev.images || []), ...images]; }
      else out.push({ role, text, images: images.length ? images : undefined });
    }
    // keep only the most recent images (token budget); older ones are described by their text
    let budget = 4;
    for (let i = out.length - 1; i >= 0; i--) {
      const imgs = out[i].images;
      if (!imgs) continue;
      if (budget <= 0) { out[i].images = undefined; continue; }
      out[i].images = imgs.slice(-budget); budget -= out[i].images!.length;
    }
    if (!out.length || out[0].role !== "user") out.unshift({ role: "user", text: "(conversation started)" });
    if (out[out.length - 1].role !== "user") out.push({ role: "user", text: "(your turn - continue)" });
    return out;
  }

  // ================================================================ conversations
  agent(id: string) { return this.db.agents.find((a) => a.id === id); }
  conv(id: string) { return this.db.conversations.find((c) => c.id === id); }

  createConversation(opts: { kind: "direct" | "team"; agentId?: string; teamId?: string; title?: string }) {
    const now = Date.now();
    let participantIds: string[] = [];
    let title = opts.title ?? "";
    if (opts.kind === "direct") { participantIds = [opts.agentId!]; title ||= this.agent(opts.agentId!)?.name ?? "Chat"; }
    else { const t = this.db.teams.find((x) => x.id === opts.teamId)!; participantIds = [...t.memberIds]; title ||= t.name; }
    const c: Conversation = { id: uid(), kind: opts.kind, agentId: opts.agentId, teamId: opts.teamId, title, participantIds,
      messages: [], status: "idle", createdAt: now, updatedAt: now };
    this.db.conversations.unshift(c);
    this.changed();
    return c;
  }

  renameConversation(id: string, title: string) { const c = this.conv(id); if (c) { c.title = title; this.changed(); } }

  private push(conv: Conversation, msg: Omit<Message, "id" | "ts">) {
    const m: Message = { id: uid(), ts: Date.now(), ...msg };
    conv.messages.push(m);
    conv.updatedAt = m.ts;
    this.changed();
    return m;
  }

  async sendMessage(convId: string, text: string, attachments: Attachment[] = []) {
    const conv = this.conv(convId)!;
    this.push(conv, { role: "user", text, attachments });
    this.learnFrom(conv, text).catch(() => {});
    for (const att of attachments.filter((a) => a.path && /^(video|audio)\//.test(a.mime))) await this.understandMedia(conv, att);
    const run = this.runs.get(convId);
    if (run) { run.again = true; if (run.paused) this.resume(convId); return; }
    await this.run(conv);
  }

  pause(convId: string) { const r = this.runs.get(convId); const c = this.conv(convId); if (r && c) { r.paused = true; c.status = "paused"; this.changed(); } }
  resume(convId: string) { const r = this.runs.get(convId); const c = this.conv(convId); if (r && c) { r.paused = false; c.status = "running"; r.wake?.(); this.changed(); } }
  stop(convId: string) {
    const r = this.runs.get(convId); const c = this.conv(convId);
    if (r && c) { r.stop = true; r.paused = false; r.abort?.abort(); r.wake?.(); c.status = "stopping"; this.changed(); }
  }
  skip(convId: string) { const r = this.runs.get(convId); if (r) { r.skip = true; r.abort?.abort(); } }

  addParticipant(convId: string, agentId: string) {
    const c = this.conv(convId)!;
    if (!c.participantIds.includes(agentId)) {
      c.participantIds.push(agentId);
      if (c.kind === "direct") c.kind = "team";
      this.push(c, { role: "system", text: `${this.agent(agentId)?.name} joined the conversation` });
    }
  }
  removeParticipant(convId: string, agentId: string) {
    const c = this.conv(convId)!;
    if (c.participantIds.length <= 1) return;
    c.participantIds = c.participantIds.filter((x) => x !== agentId);
    this.setOffice(agentId, "idle");
    this.push(c, { role: "system", text: `${this.agent(agentId)?.name} left the conversation` });
  }

  private async run(conv: Conversation) {
    const run: Run = { paused: false, stop: false, skip: false, again: false };
    this.runs.set(conv.id, run);
    conv.status = "running";
    this.changed();
    if (conv.kind === "team" && this.db.settings.autoOpenMeeting) this.emit({ type: "open-window", kind: "meeting", id: conv.id });
    try {
      do {
        run.again = false;
        if (conv.kind === "direct" && conv.participantIds.length === 1) await this.turn(conv, this.agent(conv.participantIds[0])!, run);
        else await this.teamLoop(conv, run);
      } while (run.again && !run.stop);
    } finally {
      this.runs.delete(conv.id);
      conv.status = "idle";
      for (const id of conv.participantIds) if (this.office[id]?.convId === conv.id) this.setOffice(id, "idle");
      this.changed();
    }
  }

  private async waitIfPaused(run: Run) {
    while (run.paused && !run.stop) await new Promise<void>((res) => { run.wake = res; });
  }

  private async teamLoop(conv: Conversation, run: Run) {
    const team = this.db.teams.find((t) => t.id === conv.teamId);
    const maxTurns = team?.maxTurns ?? 6;
    const spoken: string[] = [];
    for (let i = 0; i < maxTurns; i++) {
      await this.waitIfPaused(run);
      if (run.stop) break;
      for (const id of conv.participantIds) if (!spoken.includes(id)) this.setOffice(id, "meeting", conv.id);
      const next = await this.chooseNext(conv, team, spoken);
      if (!next) break;
      const lead = this.leadOf(conv, team);
      const summarizing = next.id === lead?.id && spoken.length > 0;
      await this.turn(conv, next, run, summarizing
        ? "You are the team lead. Wrap up: decisions made, who does what next, and anything the director must decide."
        : spoken.length === 0 && next.id === lead?.id ? "You are the team lead. Open: clarify the goal and tell teammates what you need from each." : "");
      spoken.push(next.id);
      if (summarizing) break;
    }
  }

  private leadOf(conv: Conversation, team?: Team) {
    const id = team?.leadId && conv.participantIds.includes(team.leadId) ? team.leadId
      : conv.participantIds.find((x) => this.agent(x)?.isManager) ?? conv.participantIds[0];
    return this.agent(id);
  }

  private async chooseNext(conv: Conversation, team: Team | undefined, spoken: string[]): Promise<Agent | undefined> {
    const members = conv.participantIds.map((id) => this.agent(id)).filter(Boolean) as Agent[];
    const lead = this.leadOf(conv, team);
    if (!spoken.length) return lead;
    const notSpoken = members.filter((m) => !spoken.includes(m.id));
    if (team?.mode === "round" || !lead) return notSpoken.find((m) => m.id !== lead?.id) ?? lead;
    if (!notSpoken.length || spoken.length >= members.length + 1) return lead;
    // smart mode: the lead decides who should speak next
    try {
      const since = conv.messages.slice(conv.messages.map((m) => m.role).lastIndexOf("user")).slice(-10)
        .map((m) => `${m.role === "user" ? "Director" : this.agent(m.agentId!)?.name ?? "System"}: ${m.text.slice(0, 400)}`).join("\n");
      const res = await this.call(lead, {
        system: `You coordinate the team "${team?.name}". Decide who should speak next.`,
        messages: [{ role: "user", text:
          `Members:\n${members.map((m) => `- id=${m.id} ${m.name} (${m.role})`).join("\n")}\nSPOKEN:${spoken.join(",")}\n\n` +
          `Discussion since the director's last message:\n${since}\n\nWho should speak next to best complete the director's request? ` +
          `Pick someone whose expertise is still missing; never the same person twice in a row. ` +
          `Answer "DONE" when the team has enough and you (the lead) should wrap up. Return JSON {"next": id or "DONE", "why": str}` }],
        json: true, maxTokens: 200, temperature: 0,
      }, "router", conv.id);
      const pick = JSON.parse(res.text.match(/\{[\s\S]*\}/)?.[0] ?? "{}").next;
      if (pick === "DONE") return lead;
      const a = members.find((m) => m.id === pick && m.id !== spoken[spoken.length - 1]);
      return a ?? notSpoken[0] ?? lead;
    } catch {
      return notSpoken[0] ?? lead;
    }
  }

  private async turn(conv: Conversation, agent: Agent, run: Run, extra = "") {
    if (!agent) return;
    run.abort = new AbortController();
    run.skip = false;
    this.setOffice(agent.id, "thinking", conv.id);
    const maxSteps = this.db.settings.maxToolSteps ?? 10;
    const system = this.systemPrompt(agent, conv, extra);
    let refusedSubmit = false;
    try {
      for (let step = 0; step <= maxSteps; step++) {
        const req = { system, messages: this.history(agent, conv), temperature: agent.temperature, signal: run.abort.signal, maxTokens: 8192 };
        let res = await this.call(agent, req, "chat", conv.id);
        let text = res.text;
        const tokens = { input: res.input, output: res.output };
        // long designs can hit the output limit: ask the model to continue where it stopped
        for (let k = 0; k < 2 && (res.truncated || hasOpenToolBlock(text)); k++) {
          res = await this.call(agent, { ...req, messages: [...req.messages, { role: "assistant", text },
            { role: "user", text: "Your reply was cut off. Continue EXACTLY where you stopped. Do not repeat anything." }] }, "chat", conv.id);
          text += res.text; tokens.input += res.input; tokens.output += res.output;
        }
        const calls = parseToolCalls(text);
        if (!calls.length || step === maxSteps) {
          const job = this.openJob(conv.id, agent.id);
          if (!refusedSubmit && this.isCreative(agent) && /\[\[SUBMIT[^\]]*type="(post|video|design|image|reel)"/i.test(text) && !job?.versions.length) {
            refusedSubmit = true;
            this.push(conv, { role: "agent", agentId: agent.id, text, status: "tool-call", tokens });
            this.push(conv, { role: "tool", agentId: agent.id, tool: "submit", text: "Submission refused: designs must be rendered first. Use use_template (or render_design / render_video), check the result, then SUBMIT." });
            continue;
          }
          let final = this.processProtocol(agent, conv, text);
          if (conv.kind === "team" && this.leadOf(conv, this.db.teams.find((t) => t.id === conv.teamId))?.id !== agent.id) final = stripSummary(final);
          this.push(conv, { role: "agent", agentId: agent.id, text: final, tokens, status: "ok", jobId: job?.id });
          this.setOffice(agent.id, "talking", conv.id, final.replace(/[#*`>]/g, "").slice(0, 120));
          this.log(agent.id, `${agent.name} replied in "${conv.title}"`, conv.id);
          return;
        }
        this.push(conv, { role: "agent", agentId: agent.id, text, status: "tool-call", tokens });
        for (const c of calls) {
          if (run.stop || run.skip) throw Object.assign(new Error("aborted"), { name: "AbortError" });
          this.setOffice(agent.id, "thinking", conv.id, TOOL_LABEL[c.tool] ?? "Working");
          const r = await this.execTool(agent, conv, c);
          this.push(conv, { role: "tool", agentId: agent.id, tool: c.tool, text: r.text, attachments: r.attachments, jobId: r.jobId });
        }
      }
    } catch (e: any) {
      if (e?.name === "AbortError" || run.skip || run.stop) {
        this.push(conv, { role: "system", text: `${agent.name} was ${run.stop ? "stopped" : "skipped"}`, status: "skipped" });
      } else {
        this.push(conv, { role: "system", text: `${agent.name} could not reply: ${e.message || e}`, status: "error" });
        this.emit({ type: "toast", level: "error", text: `${agent.name}: ${e.message || e}` });
      }
      this.setOffice(agent.id, conv.kind === "team" ? "meeting" : "idle", conv.id);
    }
  }

  // ================================================================ tools + studio
  private lastHits = new Map<string, any[]>();

  openJob(convId: string | undefined, agentId: string) {
    return this.db.studio.find((j) => j.convId === convId && j.agentId === agentId && (j.status === "working" || j.status === "review"));
  }

  private async jobFor(conv: Conversation, agent: Agent, title?: string, kind: "post" | "video" = "post") {
    let job = this.openJob(conv.id, agent.id);
    if (job) return job;
    const now = Date.now();
    job = { id: uid(), title: title || conv.title, convId: conv.id, agentId: agent.id, kind, status: "working",
      steps: [], versions: [], assets: [], createdAt: now, updatedAt: now };
    this.db.studio.unshift(job);
    if (this.db.business.logo && this.host) {
      const [, mime, b64] = /^data:([^;]+);base64,(.*)$/.exec(this.db.business.logo) ?? [];
      if (b64) { const f = await this.host.saveBase64(b64, mime, job.id, "logo"); job.assets.push({ id: uid(), name: "logo", rel: f.rel, path: f.path, preview: f.preview, source: "business" }); }
    }
    this.addStep(job, { type: "brief", agentId: agent.id, text: `${agent.name} opened "${job.title}"` });
    if (this.db.settings.autoOpenStudio) this.emit({ type: "open-window", kind: "studio", id: job.id });
    return job;
  }

  private addStep(job: StudioJob, step: Omit<StudioStep, "id" | "ts">) {
    const st: StudioStep = { id: uid(), ts: Date.now(), ...step };
    job.steps.push(st); job.updatedAt = st.ts;
    this.emit({ type: "studio", jobId: job.id, step: st });
    this.changed();
    return st;
  }

  private imageProvider() {
    return this.db.providers.find((p) => p.enabled && p.kind === "gemini" && p.apiKey) ?? this.db.providers.find((p) => p.enabled && p.kind === "openai" && p.apiKey);
  }
  private voiceProvider() {
    const pref = this.db.settings.voice?.provider ?? "auto";
    const of = (k: string) => this.db.providers.find((p) => p.enabled && p.kind === k && p.apiKey);
    return pref === "gemini" ? of("gemini") ?? of("openai") : pref === "openai" ? of("openai") ?? of("gemini") : of("gemini") ?? of("openai");
  }
  private voiceName(p: { kind: string }) { const v = this.db.settings.voice; return p.kind === "gemini" ? v?.gemini : v?.openai; }

  /** Settings > Voice Studio: synthesise a sample and return a playable data URL. */
  async previewVoice(text: string, opts: { provider?: string; voice?: string; style?: string } = {}) {
    const p = opts.provider && opts.provider !== "auto" ? this.db.providers.find((x) => x.enabled && x.kind === opts.provider && x.apiKey) : this.voiceProvider();
    if (!p) throw new Error("Add a Gemini or OpenAI key in Setup to generate voices");
    const r = await textToSpeech(p, text, opts.style ?? this.db.settings.voice?.style, opts.voice ?? this.voiceName(p));
    this.db.usage.push({ id: uid(), ts: Date.now(), providerId: p.id, providerKind: p.kind, model: "tts", purpose: "voice" as any, input: text.length, output: 0, cost: 0 });
    if (r.mime.startsWith("audio/L16")) return `data:audio/wav;base64,${Buffer.from(pcm16ToWav(r.b64)).toString("base64")}`;
    return `data:${r.mime};base64,${r.b64}`;
  }

  /** A video or audio reference was attached: watch it (Gemini) or read frames + transcript, and post a style brief for the team. */
  private async understandMedia(conv: Conversation, att: Attachment) {
    const sys = this.push(conv, { role: "system", text: `Studying the reference "${att.name}"...` });
    try {
      if (!this.host) throw new Error("media understanding works in the desktop app");
      const media = await this.host.analyzeMedia(att.path!);
      const of = (k: string) => this.db.providers.find((p) => p.enabled && p.kind === k && p.apiKey);
      let brief = "", how = "";
      const gem = of("gemini");
      if (gem) {
        try {
          const r = await geminiMediaBrief(gem, await this.host.readFile(att.path!), att.mime);
          brief = r.text; how = "watched and listened by Gemini";
          this.db.usage.push({ id: uid(), ts: Date.now(), providerId: gem.id, providerKind: gem.kind, model: r.model, convId: conv.id, purpose: "media" as any,
            input: r.input, output: r.output, cost: ((this.db.settings.prices[r.model]?.input ?? 0) * r.input + (this.db.settings.prices[r.model]?.output ?? 0) * r.output) / 1e6 });
        } catch (e: any) { how = `Gemini failed (${e.message || e}); `; }
      }
      if (!brief) {
        const oa = of("openai");
        const transcript = oa && media.audio ? await transcribe(oa, await this.host.readFile(media.audio)).catch(() => "") : "";
        const agent = conv.participantIds.map((id) => this.agent(id)).find(Boolean);
        const res = await this.call(agent, { system: "You analyse reference videos for a creative team.", messages: [{ role: "user",
          text: `${MEDIA_BRIEF_PROMPT}\n\nThe attached sheet shows ${media.frames} frames evenly spaced over ${media.duration.toFixed(1)}s (left to right, top to bottom).` +
            (transcript ? `\n\nVoice-over transcript:\n${transcript}` : "\n\n(No transcript available - judge the sound from the visuals.)"),
          images: media.sheet ? [media.sheet] : undefined }] }, "media", conv.id);
        brief = res.text; how += transcript ? "frames + transcript" : "frames only";
      }
      sys.text = `REFERENCE ANALYSIS - "${att.name}" (${media.duration.toFixed(1)}s, ${how})\n\n${brief}`;
      sys.attachments = media.sheet ? [{ id: uid(), name: "reference-frames.jpg", mime: "image/jpeg", size: media.sheet.length, dataUrl: media.sheet }] : [];
    } catch (e: any) { sys.text = `Could not study "${att.name}": ${e.message || e}`; sys.status = "error" as any; }
    this.changed();
  }

  private async execTool(agent: Agent, conv: Conversation, c: ToolCall): Promise<{ text: string; attachments?: Attachment[]; jobId?: string }> {
    const a = c.args || {};
    const host = this.host;
    const img = (dataUrl: string | undefined, name: string): Attachment[] => dataUrl ? [{ id: uid(), name, mime: "image/jpeg", size: dataUrl.length, dataUrl }] : [];
    let job: StudioJob | undefined;
    try {
      if (!host && c.tool !== "__invalid__") throw new Error("this tool works in the Smart Agents desktop app");
      switch (c.tool) {
        case "web_search": {
          const r = await host!.webSearch(String(a.query));
          job = this.openJob(conv.id, agent.id);
          if (job) this.addStep(job, { type: "search", agentId: agent.id, text: `Searched: ${a.query}` });
          this.log(agent.id, `${agent.name} searched the web: ${a.query}`, conv.id);
          return { text: r.length ? r.map((x, i) => `${i + 1}. ${x.title}\n   ${x.url}\n   ${x.snippet}`).join("\n") : "No results." };
        }
        case "read_page": {
          const t = await host!.readPage(String(a.url));
          return { text: t.slice(0, 7000) || "(empty page)" };
        }
        case "image_search": {
          job = await this.jobFor(conv, agent, a.title);
          const hits = await host!.imageSearch(String(a.query), a.orientation);
          this.lastHits.set(job.id, hits);
          const sheet = hits.length ? await host!.contactSheet(hits) : undefined;
          this.addStep(job, { type: "image_search", agentId: agent.id, text: `Image search: ${a.query} (${hits.length} found)`, image: sheet });
          return { jobId: job.id, attachments: img(sheet, "results.jpg"), text: hits.length
            ? `Found ${hits.length} images (see the numbered sheet). Use download_image with the id:\n` + hits.map((h, i) => `#${i} id=${h.id} ${h.w ?? "?"}x${h.h ?? "?"} by ${h.author ?? "unknown"} (${h.license ?? h.source})`).join("\n")
            : "No images found - try other words or generate_image." };
        }
        case "download_image": {
          job = await this.jobFor(conv, agent, a.title);
          const hits = this.lastHits.get(job.id) ?? [];
          const hit = hits.find((h) => h.id === a.id) ?? hits[Number(String(a.id ?? "").replace("#", ""))] ?? (a.url ? { url: a.url, source: "web" } : undefined);
          if (!hit) throw new Error("give an id from image_search or a url");
          const name = String(a.name || `image${job.assets.length + 1}`).replace(/[^a-z0-9_-]/gi, "_");
          const f = await host!.download(hit.url, job.id, name);
          job.assets.push({ id: uid(), name, rel: f.rel, path: f.path, preview: f.preview, source: hit.source, credit: [hit.author, hit.license].filter(Boolean).join(" · ") });
          this.addStep(job, { type: "download", agentId: agent.id, text: `Downloaded ${f.rel}`, image: f.preview });
          return { jobId: job.id, text: `Saved. Use src="${f.rel}" in your design.`, attachments: img(f.preview, name) };
        }
        case "generate_image": {
          job = await this.jobFor(conv, agent, a.title);
          const p = this.imageProvider();
          if (!p) throw new Error("image generation needs a Gemini or OpenAI key in Setup");
          const name = String(a.name || `gen${job.assets.length + 1}`).replace(/[^a-z0-9_-]/gi, "_");
          this.addStep(job, { type: "generate", agentId: agent.id, text: `Generating "${name}": ${String(a.prompt).slice(0, 120)}` });
          const out = await generateImage(p, String(a.prompt), a.aspect || "1:1", !!a.transparent);
          this.db.usage.push({ id: uid(), ts: Date.now(), providerId: p.id, providerKind: p.kind, model: imageModelFor(p) ?? "image", agentId: agent.id,
            convId: conv.id, purpose: "image" as any, input: 0, output: 0, cost: this.db.settings.prices[imageModelFor(p) ?? ""]?.output ?? 0 });
          const f = await host!.saveBase64(out.b64, out.mime, job.id, name);
          job.assets.push({ id: uid(), name, rel: f.rel, path: f.path, preview: f.preview, source: `ai:${p.kind}` });
          this.addStep(job, { type: "generate", agentId: agent.id, text: `Generated ${f.rel}`, image: f.preview });
          return { jobId: job.id, text: `Generated. Use src="${f.rel}" in your design.`, attachments: img(f.preview, name) };
        }
        case "render_design": {
          job = await this.jobFor(conv, agent, a.title, "post");
          const w = Number(a.width) || 1080, h = Number(a.height) || 1350;
          if (!a.html) throw new Error("html is required");
          const n = job.versions.length + 1;
          this.addStep(job, { type: "render", agentId: agent.id, text: `Rendering version ${n} (${w}x${h})` });
          const r = await host!.renderDesign(job.id, (job.fontCss ? `<style>${job.fontCss}</style>` : "") + String(a.html), w, h, a.platform, `v${n}`);
          const v = { id: uid(), n, agentId: agent.id, ts: Date.now(), kind: "post" as const, html: String(a.html), width: w, height: h,
            platform: a.platform, png: r.png, preview: r.preview, issues: r.issues, outline: r.outline };
          job.versions.push(v); job.status = "working"; if (a.title) job.title = a.title;
          this.addStep(job, { type: "render", agentId: agent.id, text: `Version ${n} rendered${r.issues.length ? ` - ${r.issues.length} QA issues` : " - QA clean"}`, image: r.preview, versionId: v.id });
          this.log(agent.id, `${agent.name} rendered "${job.title}" v${n}`, conv.id);
          return { jobId: job.id, attachments: img(r.preview, `v${n}.jpg`), text: `Rendered version ${n} (attached). Look at it critically.\n` +
            (r.issues.length ? `QA issues to fix:\n${r.issues.map((i: any) => `- [${i.severity}] ${i.problem} -> ${i.fix_hint}`).join("\n")}` : "QA: no layout problems found.") };
        }
        case "get_font": {
          job = await this.jobFor(conv, agent, a.title);
          const f = await host!.getFont(String(a.family), job.id);
          job.fontCss = (job.fontCss ?? "") + f.css;
          this.addStep(job, { type: "download", agentId: agent.id, text: `Font "${a.family}" downloaded (${f.files.length} weights)` });
          return { jobId: job.id, text: `Font "${a.family}" is ready. Use font-family: "${a.family}" in render_design, or font: "${a.family}" in make_kinetic_video.` };
        }
        case "render_video": {
          if (!a.__internal) return { text: "render_video is locked for reels - it makes slideshow-like videos. Use make_kinetic_video (voice-over, sound effects, beat motion) or use_template with a video template." };
          job = await this.jobFor(conv, agent, a.title, "video");
          job.kind = "video";
          const w = Number(a.width) || 1080, h = Number(a.height) || 1920, dur = Math.min(90, Number(a.duration) || 10);
          if (!a.html) throw new Error("html is required");
          const n = job.versions.length + 1;
          this.addStep(job, { type: "video", agentId: agent.id, text: `Rendering video v${n} (${dur}s)` });
          const voice: { t: number; b64: string; mime: string }[] = Array.isArray(a.__voice) ? a.__voice : [];
          const captions: any[] = [];
          const vp = !a.__voice && Array.isArray(a.voiceover) && a.voiceover.length ? this.voiceProvider() : undefined;
          for (const [li, line] of (vp ? a.voiceover : []).entries()) {
            const t = await textToSpeech(vp!, String(line.text), line.style ?? this.db.settings.voice?.style, this.voiceName(vp!));
            voice.push({ t: Number(line.t) || 0, ...t });
            const words = String(line.text).split(/\s+/); const span = Math.min(words.length * 0.38, dur - line.t);
            words.forEach((wd, i) => captions.push({ w: wd, s: line.t + span * i / words.length, e: line.t + span * (i + 1) / words.length, line: li }));
          }
          const r = await host!.renderVideo(job.id, String(a.html), w, h, dur, `v${n}`, { mood: a.music_mood || "upbeat", voice, captions, musicFile: this.assetPath(job, a.music) });
          const v = { id: uid(), n, agentId: agent.id, ts: Date.now(), kind: "video" as const, html: String(a.html), width: w, height: h, duration: dur,
            platform: a.platform, mp4: r.mp4, frames: r.frames, preview: r.frames[0], issues: [], outline: [],
            cues: r.cues.map((x: any) => ({ t: +(x.t + (x.offset ?? 0)).toFixed(2), sfx: x.sfx })), music: a.music_mood || "upbeat",
            voice: a.__voiceText ?? (a.voiceover ?? []).map((l: any) => ({ t: Number(l.t) || 0, text: String(l.text) })) };
          job.versions.push(v); if (a.title) job.title = a.title;
          this.addStep(job, { type: "video", agentId: agent.id, text: `Video v${n} ready - ${dur}s, ${r.cues.length} sound cues${voice.length ? ", voice-over" : ""}`, image: r.sheet, versionId: v.id });
          return { jobId: job.id, attachments: img(r.sheet, `v${n}-frames.jpg`), text: `Rendered video v${n}: ${dur}s with music and ${r.cues.length} sound effects. Key frames attached (left to right in time).` };
        }
        case "make_kinetic_video": {
          const kinds = new Set(BEATS.map((b) => b[0]));
          const lines: KLine[] = splitLong((Array.isArray(a.script) ? a.script : []).filter((l: any) => l && (l.text || l.items)).slice(0, 40)
            .map((l: any) => ({ ...l, beat: kinds.has(l.beat) ? l.beat : "slam", text: String(l.text ?? ""),
              src: l.src ? this.assetRel(l.src) : undefined, sfx: l.sfx?.startsWith?.("assets/") ? this.assetRel(l.sfx) : l.sfx })));
          if (!lines.length) throw new Error("script is empty - give script: [{beat, text}, ...]");
          job = await this.jobFor(conv, agent, a.title, "video"); job.kind = "video";
          const vp = a.voice === false ? undefined : this.voiceProvider();
          if (a.voice !== false && !vp) throw new Error("a voice-over is required - add a Gemini or OpenAI key in Setup (or pass voice: false for a silent cut)");
          if (a.font && !(job.fontCss ?? "").includes(String(a.font))) try { job.fontCss = (job.fontCss ?? "") + (await host!.getFont(String(a.font), job.id)).css; } catch { /* keep built-in fonts */ }
          const vstyle = `${a.voice_style ?? this.db.settings.voice?.style ?? ""} Fast-paced and punchy, no long pauses.`.trim();
          this.addStep(job, { type: "video", agentId: agent.id, text: vp ? `Recording the voice-over (${lines.length} lines, ${this.voiceName(vp)})` : `Timing ${lines.length} beats (no voice provider - silent cut)` });
          const clips: ({ b64: string; mime: string } | undefined)[] = [], durs: number[] = [];
          let vErr = "";
          for (const l of lines) {
            let c: { b64: string; mime: string } | undefined;
            if (vp) try { c = await textToSpeech(vp, plainSay(l), (l as any).style ?? vstyle, this.voiceName(vp), true); } catch (e: any) { vErr = e.message || String(e); }
            clips.push(c); durs.push(c ? Math.max(0.45, audioSeconds(c) + 0.04) : estimateDuration(l));
          }
          if (vp && clips.every((c) => !c)) throw new Error(`the voice-over failed: ${vErr} - check the voice settings in Setup > Voice Studio`);
          const { beats, duration } = scheduleBeats(lines, durs);
          const env: number[] = []; const voice: { t: number; b64: string; mime: string }[] = [];
          clips.forEach((c, i) => { if (c) { voice.push({ t: beats[i].s, ...c }); addEnvelope(env, c, beats[i].s); } });
          const pal = typeof a.palette === "object" && a.palette ? { ...PALETTES.lumi, ...a.palette } : PALETTES[String(a.palette || "lumi")] ?? PALETTES.lumi;
          const html = buildKinetic({ beats, duration, palette: { bg: pal.bg, light: "#f6f5f2", a1: pal.a1, a2: pal.a2 }, brand: this.brand(job), amp: normaliseEnvelope(env, Math.ceil(duration * 30) + 2), font: a.font, fontCss: job.fontCss });
          const r = await this.execTool(agent, conv, { tool: "render_video", args: { __internal: true, title: a.title, width: 1080, height: 1920, duration, platform: a.platform ?? "reels",
            music_mood: a.music_mood ?? "hype", music: a.music, html, __voice: voice, __voiceText: lines.map((l, i) => ({ t: beats[i].s, text: plainSay(l) })) } });
          if (vErr) r.text += `\nVoice problem: ${vErr} - the cut was timed without voice.`;
          return r;
        }
        case "find_sound": {
          job = await this.jobFor(conv, agent, a.title, "video");
          const kind = a.kind === "music" ? "music" : "sfx";
          const hits = await host!.audioSearch(String(a.query), kind);
          if (!hits.length) return { jobId: job.id, text: "No sounds found - try simpler words (e.g. 'whoosh', 'cinematic hit', 'upbeat electronic')." };
          const name = String(a.name || `${kind}${job.assets.length + 1}`).replace(/[^a-z0-9_-]/gi, "_");
          const f = await host!.download(hits[0].url, job.id, name);
          job.assets.push({ id: uid(), name, rel: f.rel, path: f.path, preview: "", source: "openverse", credit: [hits[0].title, hits[0].author, hits[0].license].filter(Boolean).join(" · ") });
          this.addStep(job, { type: "download", agentId: agent.id, text: `Found ${kind}: "${hits[0].title}" (${hits[0].seconds.toFixed(1)}s) -> ${f.rel}` });
          return { jobId: job.id, text: `Saved "${hits[0].title}" as ${f.rel} (${hits[0].license}). Use it as ${kind === "music" ? 'music: "' + f.rel + '"' : 'sfx: "' + f.rel + '" on a line'}.\nOther matches:\n` +
            hits.slice(1).map((h) => `- ${h.title} (${h.seconds.toFixed(1)}s, ${h.license}) ${h.url}`).join("\n") };
        }
        case "find_footage": {
          const key = this.db.settings.stock?.pexels;
          if (!key) throw new Error("add a free Pexels API key in Setup > Stock media to search footage");
          job = await this.jobFor(conv, agent, a.title, "video");
          const hits = await host!.footageSearch(String(a.query), a.orientation || "portrait", key);
          if (!hits.length) return { jobId: job.id, text: "No clips found - try other words." };
          const sheet = await host!.contactSheet(hits);
          const name = String(a.name || `clip${job.assets.length + 1}`).replace(/[^a-z0-9_-]/gi, "_");
          const pick = hits.find((h) => h.id === a.id) ?? hits[0];
          const f = await host!.download(pick.url, job.id, name);
          job.assets.push({ id: uid(), name, rel: f.rel, path: f.path, preview: pick.thumb, source: "pexels", credit: pick.author });
          this.addStep(job, { type: "image_search", agentId: agent.id, text: `Footage: ${a.query} -> ${f.rel}`, image: sheet });
          return { jobId: job.id, attachments: img(sheet, "clips.jpg"), text: `Saved clip #0 as ${f.rel} (${pick.seconds}s). Use it with beat "footage", src: "${f.rel}". Other clips on the sheet: ` +
            hits.map((h, i) => `#${i} ${h.seconds}s`).join(", ") };
        }
        case "use_template": {
          const t = templateById(String(a.template));
          if (!t) throw new Error(`unknown template "${a.template}". Pick one from STYLE TEMPLATES.`);
          const slots = a.slots ?? {};
          const problems = checkSlots(t, slots);
          if (problems.length) return { text: `Not rendered - fix the copy first:\n${problems.map((x) => "- " + x).join("\n")}` };
          job = await this.jobFor(conv, agent, a.title, t.kind);
          job.template = t.id;
          const images: Record<string, string> = {};
          for (const spec of t.images) {
            const v = a.images?.[spec.key];
            if (!v) continue;
            const asset = job.assets.find((x) => x.rel === v || x.name === v || x.rel === `assets/${v}`);
            images[spec.key] = asset?.rel ?? String(v);
          }
          const missing = t.images.filter((i) => !i.optional && !images[i.key]).map((i) => i.key);
          const html = buildTemplate(t, slots, images, a.palette, this.brand(job));
          this.addStep(job, { type: "render", agentId: agent.id, text: `Template "${t.name}" · palette ${typeof a.palette === "string" ? a.palette : a.palette ? "custom" : "lumi"}` });
          const r = await this.execTool(agent, conv, { tool: t.kind === "video" ? "render_video" : "render_design", args: { __internal: true,
            title: a.title, width: t.width, height: t.height, duration: t.duration, platform: a.platform ?? (t.kind === "video" ? "reels" : "facebook_feed"),
            music_mood: a.music_mood ?? t.mood, voiceover: a.voiceover, html } });
          if (missing.length) r.text += `\nNote: no image for ${missing.join(", ")} - a brand gradient was used. Generate it (see the brief) and render again for a far stronger result.`;
          return r;
        }
        case "__invalid__":
          return { text: `Your tool block was not valid JSON: ${a.raw}. Write strict JSON.` };
        default:
          return { text: `Unknown tool "${c.tool}". Use: web_search, read_page, image_search, download_image, generate_image, get_font, find_sound, find_footage, use_template, make_kinetic_video, render_design, render_video.` };
      }
    } catch (e: any) {
      if (job) this.addStep(job, { type: "error", agentId: agent.id, text: `${c.tool} failed: ${e.message || e}` });
      return { jobId: job?.id, text: `Tool ${c.tool} failed: ${e.message || e}` };
    }
  }

  private assetRel(v: string) { return String(v).startsWith("assets/") ? String(v) : `assets/${v}`; }
  private assetPath(job: StudioJob, v?: string) {
    if (!v) return undefined;
    return job.assets.find((x) => x.rel === v || x.name === v || x.rel === this.assetRel(v))?.path;
  }

  private recentTemplates() {
    return [...new Set(this.db.studio.slice(-6).reverse().map((j) => j.template).filter(Boolean))].slice(0, 3).join(", ");
  }

  private brand(job: StudioJob) {
    const b = this.db.business;
    return { name: b.name || "Your Brand", logo: job.assets.find((x) => x.name === "logo")?.rel, phone: b.phones?.[0], website: b.websites?.[0]?.replace(/^https?:\/\//, "").replace(/\/$/, "") };
  }

  async studioPreview(jobId: string, versionId?: string) {
    const job = this.db.studio.find((j) => j.id === jobId);
    const v = job?.versions.find((x) => x.id === versionId) ?? job?.versions[job.versions.length - 1];
    if (!job || !v || !this.host) return null;
    return { doc: await this.host.previewDocument(job.id, v.html, v.width, v.height), width: v.width, height: v.height };
  }

  // ================================================================ protocol tags in agent replies
  private processProtocol(agent: Agent, conv: Conversation, text: string): string {
    text = text.replace(/\[\[SUBMIT(?:\s+title="([^"]*)")?(?:\s+type="([^"]*)")?\s*\]\]([\s\S]*?)\[\[\/SUBMIT\]\]/g, (_m, title, type, body) => {
      const job = this.openJob(conv.id, agent.id);
      const v = job?.versions[job.versions.length - 1];
      const media: Attachment[] = !v ? [] : v.kind === "video"
        ? [{ id: uid(), name: `${job!.title}.mp4`, mime: "video/mp4", size: 0, path: v.mp4, dataUrl: v.preview }]
        : [{ id: uid(), name: `${job!.title}.png`, mime: "image/png", size: 0, path: v.png, dataUrl: v.preview }];
      const item = this.createApproval({ kind: "deliverable", type: type || (v ? v.kind : "document"), title: title || job?.title || "Untitled work",
        content: body.trim(), requestedBy: agent.id, convId: conv.id, attachments: media, studioJobId: job?.id } as any);
      if (job) { job.status = "submitted"; job.approvalId = item.id; this.addStep(job, { type: "submit", agentId: agent.id, text: `Submitted v${v?.n} to the Approval Desk` }); }
      return `\n📋 **Submitted to the Approval Desk:** ${item.title}${v ? ` (v${v.n} attached)` : ""}\n\n${body.trim()}\n`;
    });
    text = text.replace(/\[\[REQUEST_ACCESS\s+site="([^"]+)"(?:\s+goal="([^"]*)")?\s*\]\]/g, (_m, site, goal) => {
      this.createApproval({ kind: "access", type: "browser", title: `${agent.name} requests access to ${site}`,
        content: goal || "", requestedBy: agent.id, convId: conv.id, site: site.toLowerCase() });
      return `🔐 *Requested access to ${site} - waiting for approval.*`;
    });
    text = text.replace(/\[\[REMEMBER\]\]([\s\S]*?)\[\[\/REMEMBER\]\]/g, (_m, fact) => {
      this.addMemory(agent.id, fact.trim(), "fact", "agent");
      return `🧠 *Saved to memory:* ${fact.trim()}`;
    });
    return text.trim();
  }

  // ================================================================ long-term memory
  addMemory(agentId: string, text: string, kind: Memory["kind"] = "rule", source: Memory["source"] = "manual") {
    if (!text || this.db.memories.some((m) => m.agentId === agentId && m.text.toLowerCase() === text.toLowerCase())) return;
    this.db.memories.push({ id: uid(), agentId, text, kind, source, ts: Date.now() });
    this.log(agentId, `${this.agent(agentId)?.name} learned: ${text.slice(0, 80)}`);
    this.changed();
  }
  updateMemory(id: string, text: string) { const m = this.db.memories.find((x) => x.id === id); if (m) { m.text = text; this.changed(); } }

  private async learnFrom(conv: Conversation, text: string, force = false) {
    if (!this.db.settings.autoLearn) return;
    const lastAgentMsg = [...conv.messages].reverse().find((m) => m.role === "agent");
    if (!force && (!lastAgentMsg || !FEEDBACK_RE.test(text))) return;
    const members = conv.participantIds.map((id) => this.agent(id)).filter(Boolean) as Agent[];
    const mentioned = members.filter((m) => new RegExp(`\\b${m.name}\\b`, "i").test(text));
    const judge = mentioned[0] ?? (lastAgentMsg ? this.agent(lastAgentMsg.agentId!) : members[0]);
    if (!judge) return;
    const res = await this.call(judge, {
      system: "You extract durable lessons from a director's feedback to AI staff.",
      messages: [{ role: "user", text:
        `Team members: ${members.map((m) => `id=${m.id} ${m.name} (${m.role})`).join(", ")}\n` +
        `Last work message (${this.agent(lastAgentMsg?.agentId ?? "")?.name ?? "-"}): "${(lastAgentMsg?.text ?? "").slice(0, 600)}"\n` +
        `USER FEEDBACK: "${text}"\n\nExtract the lessons that should be remembered LONG-TERM for future work: corrections ` +
        `("don't do X"), preferences, rules, important facts. Write each as a short imperative rule. Ignore one-off ` +
        `requests and chit-chat. Return JSON {"lessons": [{"text": str, "kind": "correction|preference|rule|fact", "who": ["all"] or [ids]}]}` }],
      json: true, maxTokens: 400, temperature: 0,
    }, "memory", conv.id);
    let lessons: any[] = [];
    try { lessons = JSON.parse(res.text.match(/\{[\s\S]*\}/)?.[0] ?? "{}").lessons ?? []; } catch { return; }
    for (const l of lessons) {
      const item = typeof l === "string" ? { text: l, kind: "correction", who: ["all"] } : l;
      const targets = !item.who || item.who.includes("all")
        ? (mentioned.length ? mentioned : lastAgentMsg && conv.kind === "direct" ? [this.agent(lastAgentMsg.agentId!)!] : members)
        : members.filter((m) => item.who.includes(m.id));
      for (const t of targets) this.addMemory(t.id, item.text, item.kind ?? "correction", "auto");
    }
  }

  // ================================================================ approval desk
  createApproval(p: Partial<ApprovalItem> & Pick<ApprovalItem, "kind" | "title" | "requestedBy">): ApprovalItem {
    const now = Date.now();
    const item: ApprovalItem = { id: uid(), type: "document", content: "", attachments: [], comments: [], status: "pending",
      createdAt: now, updatedAt: now, ...p };
    this.db.approvals.unshift(item);
    this.setOffice(item.requestedBy, "waiting", item.convId, `Waiting for approval: ${item.title}`);
    this.log(item.requestedBy, `${this.agent(item.requestedBy)?.name ?? "Someone"} submitted "${item.title}" for approval`);
    this.changed();
    if (item.kind === "deliverable" && this.db.settings.aiPreReview) this.managerReview(item).catch(() => {});
    return item;
  }

  private async managerReview(item: ApprovalItem) {
    const conv = item.convId ? this.conv(item.convId) : undefined;
    const team = conv?.teamId ? this.db.teams.find((t) => t.id === conv.teamId) : undefined;
    const mgr = [team?.leadId, ...this.db.agents.filter((a) => a.isManager).map((a) => a.id)]
      .map((id) => id && this.agent(id)).find((a) => a && a.id !== item.requestedBy) as Agent | undefined;
    if (!mgr) return;
    const visuals = item.attachments.filter((a) => a.dataUrl?.startsWith("data:image")).map((a) => a.dataUrl!);
    if (["post", "video", "design", "image", "reel"].includes(item.type) && !visuals.length) {
      item.managerReview = { by: mgr.id, verdict: "changes", text: "No rendered output is attached, so there is nothing to review. Render the design first.", ts: Date.now() };
      this.changed();
      return;
    }
    this.setOffice(mgr.id, "reviewing", item.convId, `Reviewing: ${item.title}`);
    try {
      const res = await this.call(mgr, {
        system: this.systemPrompt(mgr, undefined, "You are pre-reviewing work before the directors see it."),
        messages: [{ role: "user", images: visuals.length ? visuals : undefined, text: `Review this ${item.type} from ${this.agent(item.requestedBy)?.name}: "${item.title}"\n\n${item.content.slice(0, 4000)}\n\n` +
          (visuals.length ? "The attached image(s) ARE the work - judge what you see, not the description. " : "") +
          `Check: scroll-stopping hook, hierarchy, typography, visual quality (does it look like a top agency made it?), brand, facts (no invented numbers/offers), risks. ` +
          `Return JSON {"verdict": "approve"|"changes", "score": 0-10, "text": "short review with concrete fixes"}` }],
        json: true, maxTokens: 600, temperature: 0.2,
      }, "review", item.convId);
      const r = JSON.parse(res.text.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
      item.managerReview = { by: mgr.id, verdict: r.verdict === "changes" ? "changes" : "approve", text: (r.score != null ? `Score ${r.score}/10. ` : "") + (r.text ?? ""), ts: Date.now() };
      const job = this.db.studio.find((j) => j.id === (item as any).studioJobId);
      if (job) this.addStep(job, { type: "review", agentId: mgr.id, text: `${mgr.name}: ${item.managerReview.verdict}${r.score != null ? ` (${r.score}/10)` : ""} - ${String(r.text ?? "").slice(0, 160)}` });
      item.updatedAt = Date.now();
      this.log(mgr.id, `${mgr.name} reviewed "${item.title}": ${item.managerReview.verdict}`);
      this.changed();
    } finally { this.setOffice(mgr.id, "idle"); }
  }

  commentApproval(id: string, text: string, by = "user") {
    const a = this.db.approvals.find((x) => x.id === id)!;
    a.comments.push({ id: uid(), by, text, ts: Date.now() });
    a.updatedAt = Date.now();
    this.changed();
  }

  async decideApproval(id: string, decision: "approve" | "changes" | "reject" | "publish" | "done", comment = "") {
    const a = this.db.approvals.find((x) => x.id === id)!;
    if (comment) this.commentApproval(id, comment);
    const who = this.agent(a.requestedBy);
    a.status = decision === "approve" ? "approved" : decision === "changes" ? "changes" : decision === "reject" ? "rejected"
      : decision === "publish" ? "published" : "done";
    a.updatedAt = Date.now();
    this.setOffice(a.requestedBy, "idle");
    if (decision === "approve" && a.kind === "access" && a.site) {
      this.db.access.push({ agentId: a.requestedBy, site: a.site, until: Date.now() + this.db.settings.accessMinutes * 60000 });
    }
    if (decision === "approve" && a.kind === "action" && a.actions) {
      a.status = "approved";
      this.emit({ type: "execute-actions", approvalId: a.id, site: a.site, actions: a.actions });
    }
    const sj = this.db.studio.find((j) => j.id === (a as any).studioJobId);
    if (sj) { sj.status = a.status === "approved" ? "approved" : a.status === "published" ? "published" : a.status === "changes" ? "working" : sj.status;
      this.addStep(sj, { type: "note", text: `Directors: ${a.status}${comment ? ` - ${comment}` : ""}` }); }
    this.log(a.requestedBy, `Directors ${a.status} "${a.title}"`);
    this.changed();
    const conv = a.convId ? this.conv(a.convId) : undefined;
    if (conv && who) {
      const note = decision === "changes" ? `[Approval Desk] Changes requested on "${a.title}" for ${who.name}: ${comment}`
        : `[Approval Desk] "${a.title}" was ${a.status}${comment ? `: ${comment}` : ""}`;
      this.push(conv, { role: "user", text: note });
      if (decision === "changes") {
        this.learnFrom(conv, comment, true).catch(() => {});
        if (!this.runs.get(conv.id)) {
          const run: Run = { paused: false, stop: false, skip: false, again: false };
          this.runs.set(conv.id, run); conv.status = "running"; this.changed();
          try { await this.turn(conv, who, run, `Revise "${a.title}" according to the director's changes and SUBMIT it again.`); }
          finally { this.runs.delete(conv.id); conv.status = "idle"; this.setOffice(who.id, "idle"); this.changed(); }
        }
      }
    }
  }

  async publish(approvalId: string, platform: "facebook" | "tiktok", caption?: string) {
    const a = this.db.approvals.find((x) => x.id === approvalId)!;
    const media = a.attachments.find((x) => x.path);
    if (!media || !this.host) throw new Error("Nothing to publish - this item has no rendered image or video");
    const { publishFacebook, publishTikTok } = await import("./publish");
    const bytes = await this.host.readFile(media.path!);
    const text = caption ?? a.content.replace(/```[\s\S]*?```/g, "").slice(0, 2000);
    const res = platform === "facebook" ? await publishFacebook(this.db.settings.publish, bytes, media.mime, text)
      : await publishTikTok(this.db.settings.publish, bytes, media.mime, text);
    a.status = "published"; a.updatedAt = Date.now();
    this.commentApproval(a.id, `Published to ${platform}: ${res}`);
    const sj = this.db.studio.find((j) => j.id === (a as any).studioJobId);
    if (sj) { sj.status = "published"; this.addStep(sj, { type: "note", text: `Published to ${platform}` }); }
    this.log(a.requestedBy, `"${a.title}" published to ${platform}`);
    this.changed();
    return res;
  }

  hasAccess(agentId: string, site: string) {
    return this.db.access.some((x) => x.agentId === agentId && x.site === site && x.until > Date.now());
  }

  // ================================================================ browser hub
  private directConv(agentId: string, title: string) {
    return this.db.conversations.find((c) => c.kind === "direct" && c.agentId === agentId && c.title === title)
      ?? this.createConversation({ kind: "direct", agentId, title });
  }

  async studyPage(agentId: string, site: string, url: string, pageText: string, screenshot?: string, question = "") {
    const agent = this.agent(agentId)!;
    const conv = this.directConv(agentId, `Browser · ${site}`);
    const att: Attachment[] = screenshot ? [{ id: uid(), name: "screenshot.jpg", mime: "image/jpeg", size: screenshot.length, dataUrl: screenshot }] : [];
    this.push(conv, { role: "user", text: `[Browser] Study this page: ${url}\n${question ? `Question: ${question}\n` : ""}\nVisible text:\n${pageText.slice(0, 15000)}`, attachments: att });
    this.setOffice(agentId, "browsing", conv.id, `Studying ${site}`);
    const run: Run = { paused: false, stop: false, skip: false, again: false };
    this.runs.set(conv.id, run);
    try { await this.turn(conv, agent, run, "Summarise what you see, key numbers and concrete opportunities for our business."); }
    finally { this.runs.delete(conv.id); this.setOffice(agentId, "idle"); }
    return conv.messages[conv.messages.length - 1]?.text ?? "";
  }

  async planActions(agentId: string, site: string, goal: string, pageText: string, elements: { i: number; tag: string; text: string }[]) {
    const agent = this.agent(agentId)!;
    if (!this.hasAccess(agentId, site)) {
      return this.createApproval({ kind: "access", type: "browser", title: `${agent.name} requests access to ${site}`,
        content: `Goal: ${goal}`, requestedBy: agentId, site });
    }
    this.setOffice(agentId, "browsing", undefined, `Planning on ${site}`);
    try {
      const res = await this.call(agent, {
        system: this.systemPrompt(agent, undefined, "You operate a web page through a list of numbered interactive elements."),
        messages: [{ role: "user", text: `Goal: ${goal}\nSite: ${site}\nPage text (excerpt):\n${pageText.slice(0, 6000)}\n\nInteractive elements:\n` +
          elements.slice(0, 250).map((e) => `[${e.i}] <${e.tag}> ${e.text}`).join("\n") +
          `\n\nPlan the minimal safe steps. Return JSON {"summary": str, "actions": [{"type": "click"|"type"|"scroll"|"navigate"|"wait", ` +
          `"element": number, "text": str, "url": str, "amount": number, "note": str}]}. Never enter passwords or payment details.` }],
        json: true, maxTokens: 1200, temperature: 0.2,
      }, "browser");
      const plan = JSON.parse(res.text.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
      const actions: BrowserAction[] = (plan.actions || []).map((x: any) => ({ type: x.type, selector: x.element != null ? `#${x.element}` : undefined,
        text: x.text, url: x.url, amount: x.amount, note: x.note }));
      return this.createApproval({ kind: "action", type: "browser", title: `${agent.name}: ${goal.slice(0, 60)}`,
        content: plan.summary || "", requestedBy: agentId, site, actions });
    } finally { this.setOffice(agentId, "idle"); }
  }

  reportActions(approvalId: string, result: string) {
    const a = this.db.approvals.find((x) => x.id === approvalId);
    if (!a) return;
    a.status = "done"; a.updatedAt = Date.now();
    this.commentApproval(approvalId, `Executed: ${result}`, a.requestedBy);
  }

  // ================================================================ office + activity
  setOffice(agentId: string, state: OfficeState, convId?: string, text?: string) {
    this.office[agentId] = { state, convId, text, since: Date.now() };
    this.emit({ type: "office", office: { ...this.office } });
  }
  getOffice() { return { ...this.office }; }

  log(agentId: string | undefined, text: string, convId?: string) {
    const a = { id: uid(), ts: Date.now(), agentId, text, convId };
    this.db.activity.push(a);
    this.emit({ type: "activity", activity: a });
  }
}

const TOOL_LABEL: Record<string, string> = { get_font: "Downloading a font", make_kinetic_video: "Directing the reel", find_sound: "Finding sounds", find_footage: "Finding footage", use_template: "Designing from a template", web_search: "Searching the web", read_page: "Reading a page", image_search: "Looking for images",
  download_image: "Downloading an image", generate_image: "Generating an image", render_design: "Rendering the design", render_video: "Rendering the video" };

/** Team members other than the lead may not write summaries / next steps (that is the lead's job). */
export function stripSummary(text: string) {
  const m = /\n\s*(?:-{3,}\s*\n\s*)?(?:#{1,4}\s*)?\**\s*(?:team\s+)?(?:summary|wrap[- ]?up|next steps)\b[\s\S]*$/i.exec(text);
  return m && m.index > 40 ? text.slice(0, m.index).replace(/\n\s*-{3,}\s*$/, "").trim() : text;
}

function attachText(atts: Attachment[]): string {
  const texts = atts.filter((a) => a.text);
  if (!texts.length) return "";
  return "\n" + texts.map((a) => `\n[Attached file: ${a.name}]\n\`\`\`\n${a.text!.slice(0, ATTACH_TEXT_LIMIT)}\n\`\`\``).join("\n");
}

export type EngineMethod = keyof Engine;
