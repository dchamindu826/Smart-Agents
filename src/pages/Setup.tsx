// Setup: AI providers (keys, auto-fetched models, prices per model) and general behaviour.
import { useState } from "react";
import { CheckCircle2, ExternalLink, Plus, RefreshCw, Trash2, XCircle, Search } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { Field, Modal, ago } from "../ui";
import { GEMINI_VOICES, OPENAI_VOICES, PRESETS } from "../../core/providers";
import type { ProviderConfig } from "../../core/types";

const COLORS: Record<string, string> = { gemini: "linear-gradient(135deg,#4285f4,#9b72cb,#d96570)", openai: "linear-gradient(135deg,#10a37f,#0b7a5e)",
  anthropic: "linear-gradient(135deg,#d97757,#b8573b)", compatible: "linear-gradient(135deg,#6a4fd8,#2e3192)", demo: "linear-gradient(135deg,#8f95ad,#5d6380)" };
const LETTER: Record<string, string> = { gemini: "G", openai: "AI", anthropic: "C", compatible: "API", demo: "D" };

export default function SetupPage({ nav: _ }: { nav: Nav }) {
  const { db, call } = useCore();
  const [adding, setAdding] = useState(false);
  const s = db!.settings;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="row"><h3 style={{ margin: 0 }}>AI providers</h3><span className="muted small">Keys are stored only on this computer.</span>
        <button className="btn primary right" onClick={() => setAdding(true)}><Plus size={15} />Add provider</button></div>
      {db!.providers.map((p) => <ProviderCard key={p.id} p={p} />)}

      <div className="card">
        <h3>Behaviour</h3>
        <div className="col">
          <label className="row" style={{ cursor: "pointer" }}><input type="checkbox" checked={s.autoLearn} onChange={(e) => call("updateSettings", { autoLearn: e.target.checked })} />
            <div><b>Learn from corrections automatically</b><div className="small muted">When you correct an agent, the lesson is saved to its long-term memory.</div></div></label>
          <label className="row" style={{ cursor: "pointer" }}><input type="checkbox" checked={s.aiPreReview} onChange={(e) => call("updateSettings", { aiPreReview: e.target.checked })} />
            <div><b>Manager agents pre-review submissions</b><div className="small muted">A manager agent checks work on the Approval Desk before you do.</div></div></label>
          <label className="row" style={{ cursor: "pointer" }}><input type="checkbox" checked={s.autoOpenStudio} onChange={(e) => call("updateSettings", { autoOpenStudio: e.target.checked })} />
            <div><b>Open the live Studio window when an agent starts designing</b><div className="small muted">Watch posts and videos being built, step by step.</div></div></label>
          <label className="row" style={{ cursor: "pointer" }}><input type="checkbox" checked={s.autoOpenMeeting} onChange={(e) => call("updateSettings", { autoOpenMeeting: e.target.checked })} />
            <div><b>Open the Meeting window when a team meeting starts</b><div className="small muted">Big speaker view with a live transcript.</div></div></label>
          <div className="row"><Field label="Tool steps per agent turn" hint="How many searches, downloads and renders an agent may do before answering.">
            <input className="input" style={{ width: 160 }} type="number" min={2} max={30} value={s.maxToolSteps} onChange={(e) => call("updateSettings", { maxToolSteps: +e.target.value })} /></Field></div>
          <div className="row"><Field label="Browser access lasts (minutes) after approval"><input className="input" style={{ width: 160 }} type="number" min={5} value={s.accessMinutes}
            onChange={(e) => call("updateSettings", { accessMinutes: +e.target.value })} /></Field></div>
        </div>
      </div>
      <VoiceStudio />
      <div className="card"><h3>Stock media <span className="muted small">free footage for reels</span></h3>
        <Field label="Pexels API key" hint="Free at pexels.com/api - lets agents find stock video clips. Sounds and music (Openverse) need no key.">
          <input className="input" type="password" defaultValue={db!.settings.stock?.pexels ?? ""} onBlur={(e) => call("updateSettings", { stock: { pexels: e.target.value.trim() } })} /></Field></div>
      <Publishing />
      {adding && <AddProvider onClose={() => setAdding(false)} />}
    </div>
  );
}

function ProviderCard({ p }: { p: ProviderConfig }) {
  const { db, call, toast } = useCore();
  const [key, setKey] = useState(p.apiKey);
  const [base, setBase] = useState(p.baseUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const usedBy = db!.agents.filter((a) => a.providerId === p.id).length;
  const save = async () => {
    setBusy(true);
    const r = await call("saveProvider", { ...p, apiKey: key, baseUrl: base || undefined });
    setBusy(false);
    toast(r?.ok ? `${p.name}: ${r.message}` : `${p.name}: ${r?.message}`, r?.ok ? "success" : "error");
  };
  const models = p.models.filter((m) => m.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card provider-card">
      <div className="row">
        <div className="logo" style={{ background: COLORS[p.kind] }}>{LETTER[p.kind]}</div>
        <div className="grow"><b style={{ fontSize: 15 }}>{p.name}</b>
          <div className="small muted">{p.models.length} models · used by {usedBy} agent{usedBy === 1 ? "" : "s"}
            {p.lastCheck && <> · {p.lastCheck.ok ? <CheckCircle2 size={12} color="var(--ok)" style={{ verticalAlign: -2 }} /> : <XCircle size={12} color="var(--bad)" style={{ verticalAlign: -2 }} />} checked {ago(p.lastCheck.ts)}</>}</div></div>
        <label className="row small"><input type="checkbox" checked={p.enabled} onChange={(e) => call("saveProvider", { ...p, enabled: e.target.checked })} />Enabled</label>
        {p.kind !== "demo" && <button className="btn ghost sm danger" onClick={() => confirm(`Remove ${p.name}?`) && call("removeProvider", p.id)}><Trash2 size={14} /></button>}
      </div>
      {p.kind !== "demo" && <div className="row" style={{ marginTop: 14, alignItems: "flex-end" }}>
        {p.kind === "compatible" && <Field label="Base URL"><input className="input" value={base} onChange={(e) => setBase(e.target.value)} /></Field>}
        <Field label="API key"><input className="input" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste your API key" /></Field>
        <button className="btn blue" disabled={busy} onClick={save}><RefreshCw size={14} className={busy ? "spin" : ""} />{busy ? "Checking..." : "Save & load models"}</button>
      </div>}
      {p.lastCheck && !p.lastCheck.ok && <div className="small" style={{ color: "var(--bad)", marginTop: 8 }}>{p.lastCheck.message}</div>}
      {p.models.length > 0 && <>
        <div className="divider" />
        <div className="row" style={{ marginBottom: 8 }}><b className="small">Models and your prices</b>
          <span className="tiny muted">USD per 1 million tokens - used to calculate costs on the Usage page</span>
          <div className="right row" style={{ gap: 6 }}><Search size={14} className="muted" /><input className="input" style={{ width: 200, padding: "5px 10px" }} placeholder="Filter models" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        <div style={{ maxHeight: 280, overflow: "auto" }}>
          <table className="table"><thead><tr><th>MODEL</th><th>DEFAULT</th><th>INPUT $ / 1M</th><th>OUTPUT $ / 1M</th></tr></thead>
            <tbody>{models.map((m) => { const pr = db!.settings.prices[m] ?? { input: 0, output: 0 }; return (
              <tr key={m}><td><code>{m}</code></td>
                <td><input type="radio" checked={p.defaultModel === m} onChange={() => call("saveProvider", { ...p, defaultModel: m })} /></td>
                <td><input className="input" style={{ width: 110, padding: "4px 8px" }} type="number" step="0.01" min={0} defaultValue={pr.input}
                  onBlur={(e) => call("setPrice", m, +e.target.value, pr.output)} /></td>
                <td><input className="input" style={{ width: 110, padding: "4px 8px" }} type="number" step="0.01" min={0} defaultValue={pr.output}
                  onBlur={(e) => call("setPrice", m, pr.input, +e.target.value)} /></td></tr>); })}</tbody></table>
        </div></>}
    </div>
  );
}

function AddProvider({ onClose }: { onClose: () => void }) {
  const { call, toast } = useCore();
  const [preset, setPreset] = useState(PRESETS[0]);
  const [key, setKey] = useState("");
  const [base, setBase] = useState(PRESETS[0].baseUrl ?? "");
  const [name, setName] = useState(PRESETS[0].name);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const r = await call("saveProvider", { id: "", kind: preset.kind, name, apiKey: key, baseUrl: base || undefined, models: [], enabled: true });
    setBusy(false);
    toast(r?.ok ? `${name}: ${r.message}` : `${name}: ${r?.message}`, r?.ok ? "success" : "error");
    onClose();
  };
  return (
    <Modal title="Add an AI provider" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || (preset.needsKey && !key)} onClick={add}>{busy ? "Connecting..." : "Add & load models"}</button></>}>
      <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 8 }}>
        {PRESETS.filter((x) => x.kind !== "demo").map((x) => (
          <button key={x.name} className={`conv-item ${preset.name === x.name ? "on" : ""}`} style={{ border: preset.name === x.name ? "1px solid var(--pink)" : "1px solid var(--border)" }}
            onClick={() => { setPreset(x); setName(x.name); setBase(x.baseUrl ?? ""); }}>
            <div className="avatar" style={{ width: 30, height: 30, borderRadius: 9, background: COLORS[x.kind], color: "#fff", fontSize: 11 }}>{LETTER[x.kind]}</div>
            <b className="small">{x.name}</b></button>))}
      </div>
      <Field label="Display name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {preset.kind === "compatible" && <Field label="Base URL" hint="OpenAI-compatible endpoint (ends with /v1)"><input className="input" value={base} onChange={(e) => setBase(e.target.value)} /></Field>}
      <Field label="API key" hint={preset.needsKey ? `Looks like ${preset.keyHint}` : "Optional for this provider"}>
        <input className="input" type="password" value={key} onChange={(e) => setKey(e.target.value)} /></Field>
      {preset.docs && <a className="small" href={preset.docs} target="_blank" rel="noreferrer">Get a key <ExternalLink size={11} /></a>}
      <p className="small muted" style={{ margin: 0 }}>After saving, Smart Agents connects and loads every model your key can use. Then set prices per model and pick models for each agent.</p>
    </Modal>
  );
}

function Publishing() {
  const { db, call, toast } = useCore();
  const [p, setP] = useState({ ...db!.settings.publish });
  return (
    <div className="card">
      <h3>Publishing <span className="muted small">approved posts and videos go straight to your pages</span></h3>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <Field label="Facebook Page ID"><input className="input" value={p.fbPageId} onChange={(e) => setP({ ...p, fbPageId: e.target.value })} placeholder="1234567890" /></Field>
        <Field label="Facebook Page access token" hint="Meta for Developers > Graph API Explorer, permission pages_manage_posts. Use a long-lived Page token.">
          <input className="input" type="password" value={p.fbToken} onChange={(e) => setP({ ...p, fbToken: e.target.value })} /></Field>
      </div>
      <div className="row" style={{ alignItems: "flex-start", marginTop: 10 }}>
        <Field label="TikTok access token" hint="TikTok for Developers > Content Posting API (video.publish scope). Unaudited apps can only post privately.">
          <input className="input" type="password" value={p.tiktokToken} onChange={(e) => setP({ ...p, tiktokToken: e.target.value })} /></Field>
        <Field label="TikTok privacy"><select className="input" value={p.tiktokPrivacy} onChange={(e) => setP({ ...p, tiktokPrivacy: e.target.value })}>
          <option value="SELF_ONLY">Only me (until your app is audited)</option><option value="PUBLIC_TO_EVERYONE">Public</option><option value="MUTUAL_FOLLOW_FRIENDS">Friends</option></select></Field>
      </div>
      <button className="btn primary" style={{ marginTop: 12 }} onClick={async () => { await call("updateSettings", { publish: p }); toast("Publishing settings saved", "success"); }}>Save publishing settings</button>
    </div>
  );
}

function VoiceStudio() {
  const { db, call, toast } = useCore();
  const [v, setV] = useState({ ...db!.settings.voice });
  const [text, setText] = useState("Still doing payroll by hand? One click. Done in five minutes. This is Smart HR, by LUMI.");
  const [busy, setBusy] = useState("");
  const [audio, setAudio] = useState("");
  const kind = v.provider === "openai" ? "openai" : "gemini";
  const play = async (voice?: string) => {
    setBusy(voice ?? "main");
    try { const url = await call("previewVoice", text, { provider: kind, voice: voice ?? (kind === "gemini" ? v.gemini : v.openai), style: v.style }); setAudio(url); }
    catch { /* toast shown by call */ } finally { setBusy(""); }
  };
  const pick = (name: string) => setV(kind === "gemini" ? { ...v, gemini: name } : { ...v, openai: name });
  const current = kind === "gemini" ? v.gemini : v.openai;
  return (
    <div className="card">
      <h3>Voice Studio <span className="muted small">the voice your agents use for voice-overs</span></h3>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <Field label="Voice engine"><select className="input" value={v.provider} onChange={(e) => setV({ ...v, provider: e.target.value as any })}>
          <option value="auto">Auto (Gemini first)</option><option value="gemini">Google Gemini (AI Studio voices)</option><option value="openai">OpenAI</option></select></Field>
        <Field label="Style direction" hint="How the voice should perform: energy, pace, emotion, accent. Sinhala works with Gemini voices (preview).">
          <input className="input" value={v.style} onChange={(e) => setV({ ...v, style: e.target.value })} /></Field>
      </div>
      <div className="small muted" style={{ margin: "12px 0 6px" }}>Pick a voice (click the play button to hear it with your sample line)</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 8 }}>
        {(kind === "gemini" ? GEMINI_VOICES : OPENAI_VOICES.map((n) => [n, ""] as [string, string])).map(([n, d]) => (
          <div key={n} className={`row ${current === n ? "card" : ""}`} style={{ gap: 8, padding: "8px 10px", borderRadius: 12, cursor: "pointer", border: current === n ? "1px solid var(--pink)" : "1px solid var(--border)" }} onClick={() => pick(n)}>
            <button className="btn sm" disabled={!!busy} onClick={(e) => { e.stopPropagation(); play(n); }}>{busy === n ? "..." : "▶"}</button>
            <div><b className="small">{n}</b>{d && <div className="tiny muted">{d}</div>}</div></div>))}
      </div>
      <Field label="Sample line"><textarea className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" disabled={!!busy} onClick={() => play()}>{busy === "main" ? "Generating..." : `Hear ${current}`}</button>
        {audio && <audio src={audio} controls autoPlay style={{ height: 36 }} />}
        <button className="btn primary right" onClick={async () => { await call("updateSettings", { voice: v }); toast("Voice saved - agents will use it", "success"); }}>Save voice</button>
      </div>
    </div>
  );
}
