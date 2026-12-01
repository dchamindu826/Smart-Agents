// Skills: reusable knowledge packs = instructions + attached files + code snippets.
import { useState } from "react";
import { Plus, Trash2, Code2, Megaphone, Palette, Clapperboard, PenLine, Code, Bug, GitPullRequest, MessagesSquare, Shield, KanbanSquare, Search, BarChart3, Users, Globe, MousePointerClick, Sparkles } from "lucide-react";

const ICONS: Record<string, any> = { Megaphone, Palette, Clapperboard, PenLine, Code, Bug, GitPullRequest, MessagesSquare, Shield, KanbanSquare, Search, BarChart3, Users, Globe, MousePointerClick, Sparkles };
import { useCore } from "../core";
import type { Nav } from "../App";
import { AttachmentEditor, Field, Modal } from "../ui";
import { uid, type Skill } from "../../core/types";

const CATEGORIES = ["Marketing", "Creative", "Engineering", "Operations", "Management", "Custom"];

export default function SkillsPage({ nav: _nav }: { nav: Nav }) {
  const { db } = useCore();
  const [edit, setEdit] = useState<Skill | null>(null);
  const [cat, setCat] = useState("All");
  const cats = ["All", ...new Set(db!.skills.map((s) => s.category))];
  const skills = db!.skills.filter((s) => cat === "All" || s.category === cat);
  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="tabs">{cats.map((c) => <button key={c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>{c}</button>)}</div>
        <button className="btn primary right" onClick={() => setEdit({ id: "", name: "", category: "Custom", description: "", prompt: "", attachments: [], code: [] })}><Plus size={15} />New skill</button>
      </div>
      <div className="grid-cards">
        {skills.map((s) => {
          const Icon = ICONS[s.icon ?? "Sparkles"] ?? Sparkles;
          const users = db!.agents.filter((a) => a.skillIds.includes(s.id));
          return (
            <div key={s.id} className="card col" style={{ cursor: "pointer" }} onClick={() => setEdit(s)}>
              <div className="row"><div className="avatar" style={{ width: 40, height: 40, borderRadius: 12, background: "var(--grad-blue)", color: "#fff" }}><Icon size={19} /></div>
                <div className="grow"><b>{s.name}</b><div className="tiny muted">{s.category}{s.builtIn ? " · built-in" : ""}</div></div></div>
              <div className="small muted">{s.description}</div>
              <div className="row tiny faint" style={{ marginTop: "auto" }}>
                {s.attachments.length > 0 && <span>📎 {s.attachments.length}</span>}{s.code.length > 0 && <span>{"</>"} {s.code.length}</span>}
                <span className="right">{users.length ? users.map((u) => u.name).join(", ") : "not assigned"}</span></div>
            </div>);
        })}
      </div>
      {edit && <SkillEditor initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function SkillEditor({ initial, onClose }: { initial: Skill; onClose: () => void }) {
  const { db, call } = useCore();
  const [s, setS] = useState<Skill>(JSON.parse(JSON.stringify(initial)));
  const set = (p: Partial<Skill>) => setS({ ...s, ...p });
  const assigned = db!.agents.filter((a) => a.skillIds.includes(s.id));
  return (
    <Modal title={s.id ? s.name : "New skill"} onClose={onClose} wide
      footer={<>{s.id && <button className="btn danger" style={{ marginRight: "auto" }} onClick={async () => { if (confirm("Delete this skill?")) { await call("remove", "skills", s.id); onClose(); } }}><Trash2 size={14} />Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!s.name} onClick={async () => { await call("upsert", "skills", s); onClose(); }}>Save skill</button></>}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <Field label="Skill name"><input className="input" value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Our Brand Voice" /></Field>
        <Field label="Category"><select className="input" value={s.category} onChange={(e) => set({ category: e.target.value })}>
          {[...new Set([...CATEGORIES, s.category])].map((c) => <option key={c}>{c}</option>)}</select></Field>
      </div>
      <Field label="Short description"><input className="input" value={s.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      <Field label="Instructions" hint="Methods, rules, checklists, examples - everything an expert would follow. Agents with this skill apply it in every task.">
        <textarea className="input" rows={10} value={s.prompt} onChange={(e) => set({ prompt: e.target.value })} style={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }} /></Field>
      <Field label="Knowledge files" hint="Brand guides, price lists, SOPs, examples. Text and code files are read by the agent; images are kept as references.">
        <AttachmentEditor value={s.attachments} onChange={(v) => set({ attachments: v })} /></Field>
      <Field label="Code snippets and templates">
        <div className="col">
          {s.code.map((c, i) => <div key={c.id} className="card" style={{ background: "var(--panel-2)", padding: 12 }}>
            <div className="row"><input className="input" value={c.title} placeholder="Title" onChange={(e) => { const code = [...s.code]; code[i] = { ...c, title: e.target.value }; set({ code }); }} />
              <input className="input" style={{ width: 150 }} value={c.language} placeholder="language" onChange={(e) => { const code = [...s.code]; code[i] = { ...c, language: e.target.value }; set({ code }); }} />
              <button className="btn ghost danger sm" onClick={() => set({ code: s.code.filter((x) => x.id !== c.id) })}><Trash2 size={13} /></button></div>
            <textarea className="input" rows={6} style={{ marginTop: 8, fontFamily: "ui-monospace, monospace", fontSize: 12 }} value={c.code}
              onChange={(e) => { const code = [...s.code]; code[i] = { ...c, code: e.target.value }; set({ code }); }} /></div>)}
          <button className="btn" style={{ width: "fit-content" }} onClick={() => set({ code: [...s.code, { id: uid(), title: "", language: "typescript", code: "" }] })}><Code2 size={14} />Add code snippet</button>
        </div></Field>
      {s.id && <div className="small muted">Used by: {assigned.length ? assigned.map((a) => a.name).join(", ") : "nobody yet - assign it in Staff"}</div>}
    </Modal>
  );
}
