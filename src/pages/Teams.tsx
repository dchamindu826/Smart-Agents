// Teams: group agents, choose a lead and how meetings run.
import { useState } from "react";
import { MessagesSquare, Plus, Trash2, Users, Crown } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { AgentAvatar, Field, ImagePicker, Modal } from "../ui";
import type { Team } from "../../core/types";

export default function TeamsPage({ nav }: { nav: Nav }) {
  const { db, call } = useCore();
  const [edit, setEdit] = useState<Team | null>(null);
  const meet = async (t: Team) => { const c = await call("createConversation", { kind: "team", teamId: t.id }); nav.go("chat", { convId: c.id }); };
  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <span className="muted">{db!.teams.length} teams</span>
        <button className="btn primary right" onClick={() => setEdit({ id: "", name: "", description: "", memberIds: [], mode: "smart", maxTurns: 6 })}><Plus size={15} />New team</button>
      </div>
      <div className="grid-cards">
        {db!.teams.map((t) => {
          const lead = db!.agents.find((a) => a.id === t.leadId);
          return (
            <div key={t.id} className="card col">
              <div className="row">
                <div className="avatar" style={{ width: 52, height: 52, borderRadius: 16, background: t.logo ? `center/cover url(${t.logo})` : "var(--grad-mix)", color: "#fff" }}>{!t.logo && <Users size={22} />}</div>
                <div className="grow"><b style={{ fontSize: 16 }}>{t.name}</b><div className="small muted">{t.memberIds.length} members · {t.mode === "smart" ? "lead directs" : "round table"}</div></div>
              </div>
              <div className="small muted" style={{ minHeight: 36 }}>{t.description}</div>
              <div className="row wrap" style={{ gap: 6 }}>{t.memberIds.map((id) => { const a = db!.agents.find((x) => x.id === id); return a &&
                <span key={id} className="chip"><AgentAvatar a={a} size={18} />{a.name}{id === lead?.id && <Crown size={11} color="#ffb84d" />}</span>; })}</div>
              <div className="row" style={{ marginTop: "auto" }}>
                <button className="btn sm primary" onClick={() => meet(t)}><MessagesSquare size={13} />Start meeting</button>
                <button className="btn sm right" onClick={() => setEdit(t)}>Edit</button></div>
            </div>);
        })}
      </div>
      {edit && <TeamEditor initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function TeamEditor({ initial, onClose }: { initial: Team; onClose: () => void }) {
  const { db, call } = useCore();
  const [t, setT] = useState<Team>({ ...initial });
  const set = (p: Partial<Team>) => setT({ ...t, ...p });
  const toggle = (id: string) => set({ memberIds: t.memberIds.includes(id) ? t.memberIds.filter((x) => x !== id) : [...t.memberIds, id] });
  return (
    <Modal title={t.id ? `Edit ${t.name}` : "New team"} onClose={onClose}
      footer={<>{t.id && <button className="btn danger" style={{ marginRight: "auto" }} onClick={async () => { if (confirm("Delete this team?")) { await call("remove", "teams", t.id); onClose(); } }}><Trash2 size={14} />Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!t.name || !t.memberIds.length} onClick={async () => { await call("upsert", "teams", { ...t, leadId: t.leadId && t.memberIds.includes(t.leadId) ? t.leadId : t.memberIds[0] }); onClose(); }}>Save</button></>}>
      <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
        <ImagePicker value={t.logo} onChange={(v) => set({ logo: v })} round={false} label="Team logo" />
        <div className="col grow">
          <Field label="Team name"><input className="input" value={t.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Social Media Team" /></Field>
          <Field label="Description - what this team is responsible for"><textarea className="input" value={t.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        </div>
      </div>
      <Field label="Members">
        <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 8 }}>
          {db!.agents.map((a) => { const on = t.memberIds.includes(a.id); return (
            <button key={a.id} className={`conv-item ${on ? "on" : ""}`} style={{ border: on ? "1px solid var(--pink)" : "1px solid var(--border)" }} onClick={() => toggle(a.id)}>
              <AgentAvatar a={a} size={30} /><div style={{ textAlign: "left" }}><b className="small">{a.name}</b><div className="tiny muted">{a.role}</div></div>
              {on && <span className="right pill brand">✓</span>}</button>); })}
        </div></Field>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <Field label="Team lead"><select className="input" value={t.leadId ?? ""} onChange={(e) => set({ leadId: e.target.value })}>
          {t.memberIds.map((id) => <option key={id} value={id}>{db!.agents.find((a) => a.id === id)?.name}</option>)}</select></Field>
        <Field label="Meeting style"><select className="input" value={t.mode} onChange={(e) => set({ mode: e.target.value as any })}>
          <option value="smart">Lead directs - picks who speaks next</option><option value="round">Round table - everyone once, lead sums up</option></select></Field>
        <Field label="Max turns per request"><input className="input" type="number" min={2} max={20} value={t.maxTurns} onChange={(e) => set({ maxTurns: +e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
