// Approval Desk: every deliverable, access request and browser action waits here for the directors.
import { useEffect, useState } from "react";
import { Check, Crown, KeyRound, MousePointerClick, RotateCcw, Send, Upload, X, FolderOpen, Palette, Share2 as Facebook, Music2 } from "lucide-react";
import { api, fileUrl } from "../api";
import { useCore } from "../core";
import type { Nav } from "../App";
import { AgentAvatar, Avatar, Modal, ago } from "../ui";
import { Rich } from "./Chat";
import type { ApprovalItem } from "../../core/types";

const COLS: { key: string; title: string; match: (a: ApprovalItem) => boolean; pill: string }[] = [
  { key: "pending", title: "WAITING FOR YOU", match: (a) => a.status === "pending", pill: "warn" },
  { key: "changes", title: "CHANGES REQUESTED", match: (a) => a.status === "changes", pill: "bad" },
  { key: "approved", title: "APPROVED", match: (a) => a.status === "approved", pill: "ok" },
  { key: "done", title: "PUBLISHED / DONE", match: (a) => ["published", "done", "rejected"].includes(a.status), pill: "info" },
];

export default function ApprovalsPage({ nav }: { nav: Nav }) {
  const { db } = useCore();
  const [open, setOpen] = useState<string | undefined>(nav.arg?.id);
  useEffect(() => { if (nav.arg?.id) setOpen(nav.arg.id); }, [nav.arg?.id]);
  const item = db!.approvals.find((a) => a.id === open);
  return (
    <>
      <div className="kanban">
        {COLS.map((c) => { const items = db!.approvals.filter(c.match); return (
          <div key={c.key} className="kcol">
            <h4>{c.title}<span className={`pill ${c.pill}`}>{items.length}</span></h4>
            {items.map((a) => <Card key={a.id} a={a} onClick={() => setOpen(a.id)} />)}
            {!items.length && <div className="tiny faint" style={{ padding: 8 }}>Empty</div>}
          </div>); })}
      </div>
      {item && <Detail a={item} onClose={() => setOpen(undefined)} nav={nav} />}
    </>
  );
}

function Card({ a, onClick }: { a: ApprovalItem; onClick: () => void }) {
  const { db } = useCore();
  const ag = db!.agents.find((x) => x.id === a.requestedBy);
  const Icon = a.kind === "access" ? KeyRound : a.kind === "action" ? MousePointerClick : Upload;
  return (
    <div className="kcard" onClick={onClick}>
      <div className="row"><Icon size={14} className="muted" /><span className="pill info">{a.kind === "deliverable" ? a.type : a.kind}</span><span className="right tiny faint">{ago(a.updatedAt)}</span></div>
      {a.attachments.find((x) => x.dataUrl?.startsWith("data:image")) && <img className="thumb" src={a.attachments.find((x) => x.dataUrl?.startsWith("data:image"))!.dataUrl} alt="" />}
      <b className="small">{a.title}</b>
      <div className="row tiny muted"><AgentAvatar a={ag} size={18} />{ag?.name ?? "Unknown"}
        {a.managerReview && <span className={`right pill ${a.managerReview.verdict === "approve" ? "ok" : "bad"}`}><Crown size={9} /> {a.managerReview.verdict}</span>}</div>
    </div>
  );
}

function Detail({ a, onClose, nav }: { a: ApprovalItem; onClose: () => void; nav: Nav }) {
  const { db, call } = useCore();
  const [comment, setComment] = useState("");
  const ag = db!.agents.find((x) => x.id === a.requestedBy);
  const mgr = a.managerReview && db!.agents.find((x) => x.id === a.managerReview!.by);
  const decide = async (d: string) => {
    if (d === "changes" && !comment.trim()) { alert("Write what should change - the agent will revise and learn from it."); return; }
    await call("decideApproval", a.id, d, comment.trim()); setComment("");
  };
  const who = (id: string) => id === "user" ? { name: db!.user.name, avatar: db!.user.avatar } : db!.agents.find((x) => x.id === id);
  return (
    <Modal title={a.title} onClose={onClose} wide footer={<>
      {a.convId && <button className="btn" style={{ marginRight: "auto" }} onClick={() => nav.go("chat", { convId: a.convId })}>Open conversation</button>}
      {a.status === "pending" || a.status === "changes" ? <>
        <button className="btn danger" onClick={() => decide("reject")}><X size={14} />{a.kind === "access" ? "Deny" : "Reject"}</button>
        {a.kind === "deliverable" && <button className="btn" onClick={() => decide("changes")}><RotateCcw size={14} />Request changes</button>}
        <button className="btn primary" onClick={() => decide("approve")}><Check size={14} />{a.kind === "access" ? `Grant access (${db!.settings.accessMinutes} min)` : a.kind === "action" ? "Approve & run" : "Approve"}</button>
      </> : a.status === "approved" && a.kind === "deliverable" ? <>
        <button className="btn" onClick={() => decide("changes")}><RotateCcw size={14} />Request changes</button>
        {a.attachments.some((x) => x.path) && <PublishButtons a={a} />}
        <button className="btn" onClick={() => decide("publish")}><Send size={14} />Mark as published</button></> : null}
    </>}>
      <div className="row"><AgentAvatar a={ag} size={40} /><div><b>{ag?.name}</b> <span className="muted small">{ag?.role}</span>
        <div className="tiny muted">{a.kind} · {a.type} · submitted {ago(a.createdAt)} · status <b>{a.status}</b>{a.site && ` · site ${a.site}`}</div></div></div>
      {a.attachments.filter((x) => x.path || x.dataUrl).map((m) => <div key={m.id} className="col" style={{ alignItems: "center" }}>
        {m.mime.startsWith("video/") ? <video src={fileUrl(m.path)} controls style={{ maxHeight: 520, borderRadius: 14, background: "#000" }} />
          : <img src={m.path ? fileUrl(m.path) : m.dataUrl} alt="" style={{ maxHeight: 560, maxWidth: "100%", borderRadius: 14, boxShadow: "var(--shadow)" }} />}
        {m.path && <div className="row"><button className="btn sm" onClick={() => api.openFile(m.path!)}>Open file</button>
          <button className="btn sm" onClick={() => api.showFile(m.path!)}><FolderOpen size={13} />Show in folder</button>
          {(a as any).studioJobId && <button className="btn sm" onClick={() => api.openWindow("studio", (a as any).studioJobId)}><Palette size={13} />Studio</button>}</div>}
      </div>)}
      {a.content && <div className="prose"><Rich text={a.content} /></div>}
      {a.actions && <div className="col"><b className="small">Planned browser actions</b>{a.actions.map((x, i) => (
        <div key={i} className="row small" style={{ background: "var(--panel-2)", padding: "6px 10px", borderRadius: 10 }}>
          <span className="pill info">{i + 1}. {x.type}</span>{x.selector && <code>{x.selector}</code>}{x.text && <span>"{x.text}"</span>}{x.url && <span>{x.url}</span>}
          <span className="muted">{x.note}</span></div>))}</div>}
      {mgr && <div className="card" style={{ background: "var(--panel-2)" }}>
        <div className="row"><AgentAvatar a={mgr} size={26} /><b className="small">{mgr.name}'s review</b><Crown size={13} color="#ffb84d" />
          <span className={`pill ${a.managerReview!.verdict === "approve" ? "ok" : "bad"}`}>recommends: {a.managerReview!.verdict}</span></div>
        <div className="small" style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{a.managerReview!.text}</div></div>}
      <div className="col">
        <b className="small">Comments</b>
        {a.comments.map((c) => { const w = who(c.by) as any; return (
          <div key={c.id} className="row small" style={{ alignItems: "flex-start" }}><Avatar src={w?.avatar} name={w?.name ?? "?"} color={w?.color} size={24} />
            <div><b>{w?.name}</b> <span className="faint tiny">{ago(c.ts)}</span><div style={{ whiteSpace: "pre-wrap" }}>{c.text}</div></div></div>); })}
        <textarea className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)}
          placeholder="Comment or correction - with Request changes the agent revises and remembers the lesson." />
        <button className="btn sm" style={{ width: "fit-content" }} disabled={!comment.trim()} onClick={() => { call("commentApproval", a.id, comment.trim()); setComment(""); }}>Add comment</button>
      </div>
    </Modal>
  );
}

function PublishButtons({ a }: { a: ApprovalItem }) {
  const { db, call, toast } = useCore();
  const [busy, setBusy] = useState("");
  const p = db!.settings.publish;
  const isVideo = a.attachments.some((x) => x.mime.startsWith("video/"));
  const go = async (platform: "facebook" | "tiktok") => {
    setBusy(platform);
    try { toast(`Published: ${await call("publish", a.id, platform)}`, "success"); } catch { /* toast shown by call */ } finally { setBusy(""); }
  };
  return <>
    <button className="btn blue" disabled={!!busy || !p.fbPageId || !p.fbToken} title={!p.fbToken ? "Add your Facebook Page token in Setup > Publishing" : ""} onClick={() => go("facebook")}>
      <Facebook size={14} />{busy === "facebook" ? "Publishing..." : "Publish to Facebook"}</button>
    <button className="btn primary" disabled={!!busy || !p.tiktokToken || !isVideo} title={!isVideo ? "TikTok direct upload is for videos" : !p.tiktokToken ? "Add your TikTok token in Setup > Publishing" : ""} onClick={() => go("tiktok")}>
      <Music2 size={14} />{busy === "tiktok" ? "Publishing..." : "Publish to TikTok"}</button>
  </>;
}
