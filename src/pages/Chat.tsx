// Chat: 1:1 and team conversations with live controls (pause, resume, skip, stop, add/remove members).
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Plus, Send, SkipForward, Square, Trash2, UserPlus, X, Paperclip, Pencil, Users, Palette, MonitorPlay, Search, Image as ImageIcon, Download, Wand2, Layers, Film, Globe } from "lucide-react";
import { api } from "../api";
import { useCore } from "../core";
import type { Nav } from "../App";
import { AgentAvatar, Avatar, Modal, readFiles, ago } from "../ui";
import type { Attachment, Conversation } from "../../core/types";

export default function ChatPage({ nav }: { nav: Nav }) {
  const { db, call } = useCore();
  const [sel, setSel] = useState<string | undefined>(nav.arg?.convId ?? db!.conversations[0]?.id);
  const [creating, setCreating] = useState(false);
  useEffect(() => { if (nav.arg?.convId) setSel(nav.arg.convId); }, [nav.arg?.convId]);
  const conv = db!.conversations.find((c) => c.id === sel);
  const convs = [...db!.conversations].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="chat">
      <div className="list">
        <button className="btn primary" style={{ justifyContent: "center", marginBottom: 8 }} onClick={() => setCreating(true)}><Plus size={15} />New conversation</button>
        {convs.map((c) => <ConvItem key={c.id} c={c} on={c.id === sel} onClick={() => setSel(c.id)} />)}
        {!convs.length && <div className="empty small">No conversations yet.</div>}
      </div>
      {conv ? <Room conv={conv} onDeleted={() => setSel(undefined)} /> :
        <div className="empty" style={{ margin: "auto" }}><b>Start a conversation</b>Chat 1:1 with an agent or hold a meeting with a whole team.<br /><br />
          <button className="btn primary" onClick={() => setCreating(true)}><Plus size={15} />New conversation</button></div>}
      {creating && <NewConv onClose={() => setCreating(false)} onCreated={(id) => { setSel(id); setCreating(false); }} />}
    </div>
  );
}

function ConvItem({ c, on, onClick }: { c: Conversation; on: boolean; onClick: () => void }) {
  const { db } = useCore();
  const team = db!.teams.find((t) => t.id === c.teamId);
  const last = c.messages[c.messages.length - 1];
  const lead = db!.agents.find((a) => a.id === c.participantIds[0]);
  return (
    <div className={`conv-item ${on ? "on" : ""}`} onClick={onClick}>
      {c.kind === "team" ? (team?.logo ? <Avatar src={team.logo} name={c.title} size={40} /> :
        <div className="avatar" style={{ width: 40, height: 40, background: "var(--grad-mix)", color: "#fff" }}><Users size={18} /></div>) : <AgentAvatar a={lead} size={40} />}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="row"><span className="t grow">{c.title}</span>
          {c.status !== "idle" && <span className={`pill ${c.status === "paused" ? "warn" : "info"}`}>{c.status}</span>}</div>
        <div className="p">{last ? `${last.role === "user" ? "You: " : ""}${last.text.replace(/```[\s\S]*?(```|$)/g, "").trim().slice(0, 60)}` : "No messages yet"}</div>
      </div>
    </div>
  );
}

function NewConv({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { db, call } = useCore();
  const make = async (o: any) => onCreated((await call("createConversation", o)).id);
  return (
    <Modal title="New conversation" onClose={onClose}>
      <h4 style={{ margin: 0 }}>Team meeting</h4>
      <div className="grid-cards">{db!.teams.map((t) => (
        <button key={t.id} className="card row" style={{ cursor: "pointer", textAlign: "left" }} onClick={() => make({ kind: "team", teamId: t.id })}>
          <div className="avatar" style={{ width: 40, height: 40, background: t.logo ? `center/cover url(${t.logo})` : "var(--grad-mix)", color: "#fff" }}>{!t.logo && <Users size={18} />}</div>
          <div><b>{t.name}</b><div className="tiny muted">{t.memberIds.length} members</div></div></button>))}</div>
      <h4 style={{ margin: "8px 0 0" }}>Direct chat</h4>
      <div className="grid-cards">{db!.agents.map((a) => (
        <button key={a.id} className="card row" style={{ cursor: "pointer", textAlign: "left" }} onClick={() => make({ kind: "direct", agentId: a.id })}>
          <AgentAvatar a={a} size={40} /><div><b>{a.name}</b><div className="tiny muted">{a.role}</div></div></button>))}</div>
    </Modal>
  );
}

function Room({ conv, onDeleted }: { conv: Conversation; onDeleted: () => void }) {
  const { db, office, call } = useCore();
  const [text, setText] = useState("");
  const [atts, setAtts] = useState<Attachment[]>([]);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const agents = db!.agents;
  const members = conv.participantIds.map((id) => agents.find((a) => a.id === id)!).filter(Boolean);
  const busy = conv.status === "running" || conv.status === "paused" || conv.status === "stopping";
  const thinking = members.filter((m) => office[m.id]?.convId === conv.id && office[m.id]?.state === "thinking");
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [conv.messages.length, thinking.length]);

  const send = () => {
    if (!text.trim() && !atts.length) return;
    call("sendMessage", conv.id, text.trim(), atts);
    setText(""); setAtts([]);
  };

  return (
    <div className="room">
      <div className="room-head">
        {renaming ? <input className="input" style={{ width: 260 }} autoFocus defaultValue={conv.title}
          onBlur={(e) => { call("renameConversation", conv.id, e.target.value); setRenaming(false); }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /> :
          <b style={{ fontSize: 16 }} onDoubleClick={() => setRenaming(true)}>{conv.title}</b>}
        <button className="btn ghost sm" onClick={() => setRenaming(true)}><Pencil size={12} /></button>
        <div className="row wrap" style={{ gap: 6 }}>
          {members.map((m) => (
            <span key={m.id} className="chip"><AgentAvatar a={m} size={18} />{m.name}
              {members.length > 1 && <button title="Remove from conversation" onClick={() => call("removeParticipant", conv.id, m.id)}><X size={12} /></button>}</span>))}
          <div style={{ position: "relative" }}>
            <button className="btn sm" onClick={() => setAdding(!adding)}><UserPlus size={13} />Add</button>
            {adding && <div className="card" style={{ position: "absolute", top: 34, left: 0, zIndex: 10, width: 230, padding: 8, boxShadow: "var(--shadow)" }}>
              {agents.filter((a) => !conv.participantIds.includes(a.id)).map((a) => (
                <div key={a.id} className="conv-item" onClick={() => { call("addParticipant", conv.id, a.id); setAdding(false); }}>
                  <AgentAvatar a={a} size={26} /><span className="small"><b>{a.name}</b> · {a.role}</span></div>))}
              {agents.every((a) => conv.participantIds.includes(a.id)) && <span className="small muted">Everyone is here.</span>}
            </div>}
          </div>
        </div>
        <div className="right row">
          {conv.kind === "team" && <button className="btn sm" onClick={() => api.openWindow("meeting", conv.id)}><MonitorPlay size={13} />Meeting view</button>}
          {db!.studio.filter((j) => j.convId === conv.id).slice(0, 2).map((j) => <button key={j.id} className="btn sm" onClick={() => api.openWindow("studio", j.id)}><Palette size={13} />Studio</button>)}
          {busy && (conv.status === "paused"
            ? <button className="btn sm blue" onClick={() => call("resume", conv.id)}><Play size={13} />Resume</button>
            : <button className="btn sm" onClick={() => call("pause", conv.id)} disabled={conv.status === "stopping"}><Pause size={13} />Pause</button>)}
          {busy && <button className="btn sm" onClick={() => call("skip", conv.id)} title="Skip the agent who is speaking"><SkipForward size={13} />Skip</button>}
          {busy && <button className="btn sm danger" onClick={() => call("stop", conv.id)}><Square size={12} />Stop</button>}
          {!busy && <button className="btn sm ghost danger" title="Delete conversation" onClick={() => { if (confirm("Delete this conversation?")) { call("remove", "conversations", conv.id); onDeleted(); } }}><Trash2 size={14} /></button>}
        </div>
      </div>

      <div className="msgs">
        {!conv.messages.length && <div className="empty"><b>{conv.kind === "team" ? "Team meeting room" : `Chat with ${members[0]?.name}`}</b>
          {conv.kind === "team" ? "Give the team a task - the lead opens, the right people contribute, and the lead wraps up." :
            "Ask anything. Corrections you give are remembered long-term."}</div>}
        {conv.messages.map((m) => {
          if (m.role === "agent" && m.status === "tool-call") return <ToolCallRow key={m.id} m={m} />;
          if (m.role === "tool") return <ToolResultRow key={m.id} m={m} />;
          if (m.role === "system" && m.text.startsWith("REFERENCE ANALYSIS")) return <RefBrief key={m.id} m={m} />;
          if (m.role === "system") return <div key={m.id} className={`sysmsg ${m.status === "error" ? "error" : ""}`}>{m.text}</div>;
          const a = agents.find((x) => x.id === m.agentId);
          const me = m.role === "user";
          return (
            <div key={m.id} className={`msg ${me ? "me" : ""}`}>
              {me ? <Avatar src={db!.user.avatar} name={db!.user.name} color="#7c8cff" size={34} /> : <AgentAvatar a={a} size={34} />}
              <div style={{ minWidth: 0 }}>
                <div className="who" style={me ? { justifyContent: "flex-end" } : undefined}>
                  {me ? db!.user.name : a?.name ?? "Agent"}{!me && <span className="role">{a?.role}</span>}<span className="faint tiny">{ago(m.ts)}</span></div>
                <div className="b"><Rich text={m.text} />
                  {m.attachments?.map((x) => x.dataUrl?.startsWith("data:image") ? <img key={x.id} src={x.dataUrl} alt={x.name} /> :
                    <div key={x.id} className="att" style={{ marginTop: 6 }}><Paperclip size={12} />{x.name}</div>)}</div>
              </div>
            </div>);
        })}
        {thinking.map((t) => <div key={t.id} className="typing"><AgentAvatar a={t} size={22} />{t.name} is thinking <span className="dots"><i /><i /><i /></span></div>)}
        {conv.status === "paused" && <div className="sysmsg">Meeting paused - press Resume to continue, or send a message.</div>}
        <div ref={endRef} />
      </div>

      <div className="composer">
        {!!atts.length && <div className="row wrap">{atts.map((a) => <span key={a.id} className="att">{a.name}
          <button className="btn ghost sm" style={{ padding: 0 }} onClick={() => setAtts(atts.filter((x) => x.id !== a.id))}><X size={12} /></button></span>)}</div>}
        <div className="box">
          <textarea rows={1} value={text} placeholder={conv.kind === "team" ? "Message the team... (mention a name to direct it)" : `Message ${members[0]?.name}...`}
            onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = e.target.scrollHeight + "px"; }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button className="icon-btn" onClick={() => fileRef.current?.click()} title="Attach files"><Paperclip size={16} /></button>
          <button className="btn primary" onClick={send}><Send size={15} />Send</button>
          <input ref={fileRef} type="file" multiple hidden onChange={async (e) => { if (e.target.files) setAtts([...atts, ...(await readFiles(e.target.files))]); e.target.value = ""; }} />
        </div>
      </div>
    </div>
  );
}

// minimal formatting: ``` code blocks and **bold**
export function Rich({ text }: { text: string }) {
  const parts = useMemo(() => text.split(/(```[\s\S]*?```)/g), [text]);
  return <>{parts.map((p, i) => p.startsWith("```")
    ? <pre key={i} style={{ background: "var(--bg-2)", padding: 10, borderRadius: 10, overflow: "auto", fontSize: 12, margin: "6px 0" }}>{p.replace(/^```\w*\n?|```$/g, "")}</pre>
    : <Fragment key={i}>{p.split(/(\*\*[^*]+\*\*)/g).map((s, j) => s.startsWith("**") ? <b key={j}>{s.slice(2, -2)}</b> : s)}</Fragment>)}</>;
}

const TOOL_UI: Record<string, [any, string]> = { web_search: [Search, "searched the web"], read_page: [Globe, "read a page"], image_search: [ImageIcon, "searched images"],
  download_image: [Download, "downloaded an image"], generate_image: [Wand2, "generated an image"], render_design: [Layers, "rendered the design"], use_template: [Layers, "designed from a template"],
  render_video: [Film, "rendered the video"], submit: [Send, "submission check"] };

function ToolCallRow({ m }: { m: any }) {
  const { db } = useCore();
  const a = db!.agents.find((x) => x.id === m.agentId);
  const said = m.text.replace(/```[\s\S]*?(```|$)/g, "").trim();
  const tools = [...m.text.matchAll(/"tool"\s*:\s*"([a-z_]+)"/g)].map((x: any) => x[1]);
  const args = [...m.text.matchAll(/"(?:query|prompt|title)"\s*:\s*"([^"]{0,80})/g)].map((x: any) => x[1]);
  return (
    <div className="toolrow"><AgentAvatar a={a} size={20} /><b>{a?.name}</b>{said && <span>{said.slice(0, 160)}</span>}
      {tools.map((t, i) => { const [I, label] = TOOL_UI[t] ?? [Wand2, t]; return <span key={i} className="toolchip"><I size={12} />{label}{args[i] ? `: ${args[i]}` : ""}</span>; })}</div>
  );
}

function ToolResultRow({ m }: { m: any }) {
  const [I, label] = TOOL_UI[m.tool] ?? [Wand2, m.tool];
  const img = m.attachments?.find((x: any) => x.dataUrl?.startsWith("data:image"));
  const first = String(m.text).split("\n")[0].slice(0, 140);
  return (
    <div className="toolrow" style={{ alignItems: "flex-start" }}>
      <span className="toolchip"><I size={12} />{label}</span><span style={{ maxWidth: 520 }}>{first}</span>
      {img && <img className="toolimg" src={img.dataUrl} alt="" onClick={() => m.jobId && api.openWindow("studio", m.jobId)} title="Open in Studio" />}
    </div>
  );
}

function RefBrief({ m }: { m: any }) {
  const [open, setOpen] = useState(false);
  const [head, ...rest] = String(m.text).split("\n");
  const img = m.attachments?.[0]?.dataUrl;
  return (
    <div className="card" style={{ margin: "8px auto", maxWidth: 760, padding: 14 }}>
      <div className="row" style={{ alignItems: "flex-start", gap: 14 }}>
        {img && <img src={img} alt="" style={{ width: 210, borderRadius: 10, flex: "none" }} />}
        <div className="grow"><b className="small">{head.replace("REFERENCE ANALYSIS - ", "Reference studied: ")}</b>
          <div className="small muted" style={{ whiteSpace: "pre-wrap", marginTop: 6, maxHeight: open ? "none" : 120, overflow: "hidden" }}>{rest.join("\n").trim()}</div>
          <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show full brief"}</button></div>
      </div>
    </div>
  );
}
