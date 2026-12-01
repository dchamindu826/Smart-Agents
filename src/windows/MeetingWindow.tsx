// Meeting window: the team on stage. The current speaker is big, the transcript types out live.
import { useEffect, useRef, useState } from "react";
import { Circle, Pause, Play, Send, SkipForward, Square, Palette } from "lucide-react";
import { useCore } from "../core";
import { api } from "../api";
import { AgentAvatar, Avatar } from "../ui";
import { Rich } from "../pages/Chat";
import { useRecorder } from "./recorder";
import type { Message } from "../../core/types";

export default function MeetingWindow({ convId }: { convId: string }) {
  const { db, office, call } = useCore();
  const conv = db!.conversations.find((c) => c.id === convId);
  const rec = useRecorder(`meeting-${(conv?.title ?? "team").replace(/[^a-z0-9]+/gi, "-")}`);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = `Meeting · ${conv?.title ?? ""}`; }, [conv?.title]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [conv?.messages.length]);
  if (!conv) return <div className="empty" style={{ marginTop: 120 }}><b>Meeting not found</b></div>;

  const members = conv.participantIds.map((id) => db!.agents.find((a) => a.id === id)!).filter(Boolean);
  const live = members.find((m) => office[m.id]?.convId === conv.id && office[m.id]?.state === "thinking")
    ?? members.find((m) => office[m.id]?.convId === conv.id && office[m.id]?.state === "talking");
  const lastAgentMsg = [...conv.messages].reverse().find((m) => m.role === "agent" && m.status !== "tool-call");
  const speaker = live ?? db!.agents.find((a) => a.id === lastAgentMsg?.agentId) ?? members[0];
  const st = speaker ? office[speaker.id] : undefined;
  const busy = conv.status !== "idle";
  const jobs = db!.studio.filter((j) => j.convId === conv.id);
  const team = db!.teams.find((t) => t.id === conv.teamId);
  const visible = conv.messages.filter((m) => m.role !== "tool" && m.status !== "tool-call").slice(-30);

  return (
    <div className="meeting">
      <header className="studio-top">
        {team?.logo ? <Avatar src={team.logo} name={team.name} size={34} /> : <img src="./mark.svg" alt="" style={{ width: 34 }} />}
        <div><b className="st-title">{conv.title}</b><div className="tiny muted">{members.length} in the room · {busy ? conv.status : "waiting for the director"}</div></div>
        <div className="row right">
          {jobs.map((j) => <button key={j.id} className="btn sm" onClick={() => api.openWindow("studio", j.id)}><Palette size={13} />{j.title.slice(0, 24)}</button>)}
          {busy && (conv.status === "paused" ? <button className="btn sm blue" onClick={() => call("resume", conv.id)}><Play size={13} />Resume</button>
            : <button className="btn sm" onClick={() => call("pause", conv.id)}><Pause size={13} />Pause</button>)}
          {busy && <button className="btn sm" onClick={() => call("skip", conv.id)}><SkipForward size={13} />Skip</button>}
          {busy && <button className="btn sm danger" onClick={() => call("stop", conv.id)}><Square size={12} />Stop</button>}
          <button className={`btn sm ${rec.recording ? "danger" : ""}`} onClick={rec.toggle}>{rec.recording ? <><Square size={12} />Stop {rec.seconds}s</> : <><Circle size={12} fill="#fb7185" color="#fb7185" />Record</>}</button>
        </div>
      </header>
      <div className="mt-body">
        <section className="mt-stage">
          {speaker && <div className={`mt-speaker ${st?.state ?? "idle"}`} style={{ ["--c" as any]: speaker.color }}>
            <div className="mt-halo" /><div className="mt-ring"><AgentAvatar a={speaker} size={170} /></div>
            <h2>{speaker.name}</h2><div className="muted">{speaker.role}</div>
            <div className="mt-status">{st?.state === "thinking" ? <>{st.text ?? "Thinking"} <span className="dots"><i /><i /><i /></span></> :
              st?.state === "talking" ? <span className="eq"><i /><i /><i /><i /><i /></span> : busy ? "listening" : "ready"}</div>
          </div>}
          <div className="mt-seats">{members.filter((m) => m.id !== speaker?.id).map((m) => { const s = office[m.id]; return (
            <div key={m.id} className={`mt-seat ${s?.convId === conv.id ? s.state : "idle"}`}><AgentAvatar a={m} size={64} /><b>{m.name}</b>
              <span className="tiny muted">{s?.convId === conv.id && s.state === "thinking" ? "thinking..." : m.role}</span></div>); })}
            <div className="mt-seat me"><Avatar src={db!.user.avatar} name={db!.user.name} color="#7c8cff" size={64} /><b>{db!.user.name}</b><span className="tiny muted">Director</span></div>
          </div>
        </section>
        <section className="mt-transcript">
          <div className="st-h">Live transcript</div>
          <div className="mt-lines">
            {visible.map((m, i) => <Line key={m.id} m={m} live={i === visible.length - 1 && m.role === "agent" && Date.now() - m.ts < 15000} />)}
            {live && <div className="typing"><AgentAvatar a={live} size={22} />{live.name} is {office[live.id]?.text?.toLowerCase() ?? "thinking"} <span className="dots"><i /><i /><i /></span></div>}
            <div ref={end} />
          </div>
          <div className="composer" style={{ padding: "12px 0 0" }}><div className="box">
            <textarea rows={1} value={text} placeholder="Speak to the team..." onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) { call("sendMessage", conv.id, text.trim(), []); setText(""); } } }} />
            <button className="btn primary" onClick={() => { if (text.trim()) { call("sendMessage", conv.id, text.trim(), []); setText(""); } }}><Send size={14} /></button>
          </div></div>
        </section>
      </div>
    </div>
  );
}

function Line({ m, live }: { m: Message; live: boolean }) {
  const { db } = useCore();
  const a = db!.agents.find((x) => x.id === m.agentId);
  const [n, setN] = useState(live ? 0 : m.text.length);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setN((k) => { if (k >= m.text.length) { clearInterval(t); return k; } return k + Math.max(2, Math.round(m.text.length / 120)); }), 16);
    return () => clearInterval(t);
  }, [m.id]);
  if (m.role === "system") return <div className="sysmsg">{m.text}</div>;
  const me = m.role === "user";
  return (
    <div className={`mt-line ${me ? "me" : ""}`}>
      {me ? <Avatar src={db!.user.avatar} name={db!.user.name} color="#7c8cff" size={28} /> : <AgentAvatar a={a} size={28} />}
      <div className="grow"><b className="small" style={{ color: me ? "var(--cyan)" : a?.color }}>{me ? db!.user.name : a?.name}</b>
        <div className="mt-text"><Rich text={m.text.slice(0, n)} />{n < m.text.length && <span className="caret" />}</div>
        {m.attachments?.filter((x) => x.dataUrl?.startsWith("data:image")).map((x) => <img key={x.id} src={x.dataUrl} alt="" className="toolimg" style={{ marginTop: 6 }} />)}
      </div>
    </div>
  );
}
