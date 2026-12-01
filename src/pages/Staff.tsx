// Staff: hire and configure AI agents - profile, AI model, skills, and long-term memory.
import { useState } from "react";
import { Brain, MessagesSquare, Plus, Trash2, Crown } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { AgentAvatar, Field, ImagePicker, Modal, PALETTE, ago } from "../ui";
import type { Agent } from "../../core/types";

export default function StaffPage({ nav }: { nav: Nav }) {
  const { db, call } = useCore();
  const [edit, setEdit] = useState<Agent | null>(null);
  const blank = (): Agent => {
    const p = db!.providers.find((x) => x.enabled && x.kind !== "demo") ?? db!.providers[0];
    return { id: "", name: "", role: "", color: PALETTE[db!.agents.length % PALETTE.length], instructions: "", providerId: p?.id ?? "",
      model: p?.defaultModel ?? "", skillIds: [], isManager: false, temperature: 0.7, createdAt: Date.now() };
  };
  const chat = async (a: Agent) => {
    const c = db!.conversations.find((x) => x.kind === "direct" && x.agentId === a.id) ?? await call("createConversation", { kind: "direct", agentId: a.id });
    nav.go("chat", { convId: c!.id });
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <span className="muted">{db!.agents.length} agents on staff</span>
        <button className="btn primary right" onClick={() => setEdit(blank())}><Plus size={15} />Hire agent</button>
      </div>
      <div className="grid-cards">
        {db!.agents.map((a) => {
          const p = db!.providers.find((x) => x.id === a.providerId);
          const mem = db!.memories.filter((m) => m.agentId === a.id).length;
          return (
            <div key={a.id} className="card agent-card">
              <div className="top-row">
                <AgentAvatar a={a} size={56} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}><b style={{ fontSize: 16 }}>{a.name}</b>{a.isManager && <Crown size={14} color="#ffb84d" />}</div>
                  <div className="muted small">{a.role}</div>
                </div>
              </div>
              <div className="row wrap" style={{ gap: 6 }}>
                <span className={`pill ${p?.kind === "demo" ? "warn" : p ? "info" : "bad"}`}>{p ? `${p.name.split(" ")[0]} · ${a.model}` : "no AI model"}</span>
                <span className="pill brand"><Brain size={10} style={{ verticalAlign: -1 }} /> {mem} memories</span>
              </div>
              <div className="row wrap" style={{ gap: 5 }}>{a.skillIds.slice(0, 4).map((s) => <span key={s} className="chip">{db!.skills.find((k) => k.id === s)?.name ?? s}</span>)}
                {a.skillIds.length > 4 && <span className="chip">+{a.skillIds.length - 4}</span>}</div>
              <div className="row" style={{ marginTop: "auto" }}>
                <button className="btn sm" onClick={() => chat(a)}><MessagesSquare size={13} />Chat</button>
                <button className="btn sm right" onClick={() => setEdit(a)}>Edit</button>
              </div>
            </div>);
        })}
      </div>
      {edit && <AgentEditor initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function AgentEditor({ initial, onClose }: { initial: Agent; onClose: () => void }) {
  const { db, call } = useCore();
  const [a, setA] = useState<Agent>({ ...initial });
  const [tab, setTab] = useState<"profile" | "ai" | "skills" | "memory">("profile");
  const [newMem, setNewMem] = useState("");
  const set = (p: Partial<Agent>) => setA({ ...a, ...p });
  const provider = db!.providers.find((p) => p.id === a.providerId);
  const memories = db!.memories.filter((m) => m.agentId === a.id);
  const save = async () => { if (!a.name.trim()) return; await call("upsert", "agents", a); onClose(); };
  const cats = [...new Set(db!.skills.map((s) => s.category))];

  return (
    <Modal title={a.id ? `Edit ${a.name}` : "Hire a new agent"} onClose={onClose} wide
      footer={<>{a.id && <button className="btn danger" style={{ marginRight: "auto" }} onClick={async () => { if (confirm(`Remove ${a.name} from the company?`)) { await call("remove", "agents", a.id); onClose(); } }}><Trash2 size={14} />Remove</button>}
        <button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>{a.id ? "Save" : "Hire"}</button></>}>
      <div className="tabs">{(["profile", "ai", "skills", "memory"] as const).map((t) =>
        <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{{ profile: "Profile", ai: "AI model", skills: `Skills (${a.skillIds.length})`, memory: `Memory (${memories.length})` }[t]}</button>)}</div>

      {tab === "profile" && <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
        <div className="col"><ImagePicker value={a.avatar} onChange={(v) => set({ avatar: v })} size={110} label="Upload DP" />
          <div className="row wrap" style={{ gap: 5, width: 200 }}>{PALETTE.map((c) => <button key={c} onClick={() => set({ color: c })}
            style={{ width: 20, height: 20, borderRadius: 20, background: c, border: a.color === c ? "2px solid var(--text)" : "0", cursor: "pointer" }} />)}</div></div>
        <div className="col grow">
          <div className="row"><Field label="Name"><input className="input" value={a.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Nethmi" /></Field>
            <Field label="Role"><input className="input" value={a.role} onChange={(e) => set({ role: e.target.value })} placeholder="e.g. Senior Designer" /></Field></div>
          <Field label="Personality and how they work" hint="Write it like a job description + personality. This shapes every answer.">
            <textarea className="input" rows={5} value={a.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field>
          <label className="row small" style={{ cursor: "pointer" }}><input type="checkbox" checked={a.isManager} onChange={(e) => set({ isManager: e.target.checked })} />
            <Crown size={14} color="#ffb84d" /> Manager - leads teams and pre-reviews work on the Approval Desk</label>
        </div>
      </div>}

      {tab === "ai" && <div className="col">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Field label="AI provider"><select className="input" value={a.providerId} onChange={(e) => { const p = db!.providers.find((x) => x.id === e.target.value); set({ providerId: e.target.value, model: p?.defaultModel ?? p?.models[0] ?? "" }); }}>
            <option value="">Choose...</option>{db!.providers.filter((p) => p.enabled).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label={`Model (${provider?.models.length ?? 0} available)`}>
            <select className="input" value={provider?.models.includes(a.model) ? a.model : "__custom"} onChange={(e) => e.target.value !== "__custom" && set({ model: e.target.value })}>
              {provider?.models.map((m) => <option key={m} value={m}>{m}{db!.settings.prices[m] ? `  ($${db!.settings.prices[m].input}/$${db!.settings.prices[m].output} per 1M)` : ""}</option>)}
              <option value="__custom">Other model id...</option></select></Field>
        </div>
        {provider && !provider.models.includes(a.model) && <Field label="Custom model id"><input className="input" value={a.model} onChange={(e) => set({ model: e.target.value })} /></Field>}
        <Field label={`Creativity (temperature ${a.temperature.toFixed(1)})`} hint="Lower = precise and consistent (code, support). Higher = more creative (ideas, copy).">
          <input type="range" min={0} max={1.2} step={0.1} value={a.temperature} onChange={(e) => set({ temperature: +e.target.value })} /></Field>
        {!db!.providers.some((p) => p.enabled && p.kind !== "demo") && <div className="card small" style={{ background: "var(--panel-2)" }}>
          Add your Gemini, ChatGPT or Claude API key in <b>Setup</b> - the available models load automatically.</div>}
      </div>}

      {tab === "skills" && <div className="col">
        {cats.map((c) => <div key={c}><div className="nav-label" style={{ margin: "4px 0 8px" }}>{c.toUpperCase()}</div>
          <div className="row wrap" style={{ gap: 8 }}>{db!.skills.filter((s) => s.category === c).map((s) => {
            const on = a.skillIds.includes(s.id);
            return <button key={s.id} className={`chip ${on ? "on" : ""}`} style={{ cursor: "pointer", padding: "6px 12px" }} title={s.description}
              onClick={() => set({ skillIds: on ? a.skillIds.filter((x) => x !== s.id) : [...a.skillIds, s.id] })}>{on ? "✓ " : "+ "}{s.name}</button>;
          })}</div></div>)}
        <span className="small muted">Create new skills with your own instructions, files and code in the Skills page.</span>
      </div>}

      {tab === "memory" && <div className="col">
        <p className="small muted" style={{ margin: 0 }}>{a.name || "This agent"} remembers these forever and follows them in every task. Corrections you give in chat
          ("don't...", "wrong...", "epa...", "waradi...") are learned automatically.</p>
        {a.id ? <div className="row"><input className="input" value={newMem} placeholder="Add a rule, e.g. Always write captions under 80 words"
          onChange={(e) => setNewMem(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && newMem.trim()) { call("addMemory", a.id, newMem.trim(), "rule", "manual"); setNewMem(""); } }} />
          <button className="btn" onClick={() => { if (newMem.trim()) { call("addMemory", a.id, newMem.trim(), "rule", "manual"); setNewMem(""); } }}>Add</button></div>
          : <span className="small muted">Save the agent first.</span>}
        {memories.map((m) => <div key={m.id} className="row" style={{ background: "var(--panel-2)", borderRadius: 12, padding: "8px 12px" }}>
          <span className={`pill ${m.kind === "correction" ? "bad" : m.kind === "preference" ? "info" : "ok"}`}>{m.kind}</span>
          <input className="input grow" style={{ background: "none", border: 0, padding: 0 }} defaultValue={m.text} onBlur={(e) => e.target.value !== m.text && call("updateMemory", m.id, e.target.value)} />
          <span className="tiny faint">{m.source} · {ago(m.ts)}</span>
          <button className="btn ghost sm danger" onClick={() => call("remove", "memories", m.id)}><Trash2 size={13} /></button></div>)}
        {a.id && !memories.length && <div className="empty small">No memories yet.</div>}
      </div>}
    </Modal>
  );
}
