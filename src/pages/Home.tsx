// Home: the live 2D office. Every movement comes from real engine events (no fake animation).
import { useEffect, useMemo, useState } from "react";
import { Bot, ClipboardCheck, DollarSign, MessagesSquare, Plus, UsersRound } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { AgentAvatar, ago, money } from "../ui";
import type { Agent, OfficeStatus } from "../../core/types";

const STATE_LABEL: Record<string, string> = { idle: "at desk", thinking: "thinking", talking: "talking", meeting: "in meeting",
  reviewing: "reviewing", waiting: "awaiting approval", browsing: "browsing" };

const TABLES = [{ x: 79.5, y: 35, rx: 6.5, ry: 9 }];

export default function HomePage({ nav }: { nav: Nav }) {
  const { db, office, activity, call } = useCore();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  const agents = db!.agents;

  // where everyone stands, derived from the live office state
  const positions = useMemo(() => layout(agents, office, db!.conversations), [agents, office, db!.conversations]);
  const meetings = db!.conversations.filter((c) => c.status === "running" || c.status === "paused");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const costToday = db!.usage.filter((u) => u.ts >= today.getTime()).reduce((a, u) => a + u.cost, 0);
  const pending = db!.approvals.filter((a) => a.status === "pending");

  const openChat = async (a: Agent) => {
    const existing = db!.conversations.find((c) => c.kind === "direct" && c.agentId === a.id);
    const conv = existing ?? await call("createConversation", { kind: "direct", agentId: a.id });
    nav.go("chat", { convId: conv!.id });
  };

  return (
    <div className="bento">
      <div className="card span-9" style={{ padding: 14 }}>
        <div className="row" style={{ margin: "2px 4px 12px" }}>
          <h3 style={{ margin: 0 }}>Live office</h3>
          <span className="muted small">{meetings.length ? `${meetings.length} meeting${meetings.length > 1 ? "s" : ""} running` : "Everyone is at their desk"}</span>
          <div className="right row small muted">
            {["thinking", "meeting", "reviewing", "waiting"].map((s) => <span key={s} className="row" style={{ gap: 5 }}>
              <i style={{ width: 9, height: 9, borderRadius: 9, background: s === "thinking" ? "#6a4fd8" : s === "meeting" ? "#1b75bc" : s === "reviewing" ? "#ec2d7a" : "#ffb84d" }} />{STATE_LABEL[s]}</span>)}
          </div>
        </div>
        <div className="office">
          <div className="room" style={{ left: "2%", top: "5%", width: "56%", height: "90%" }}><span>WORKSPACE</span></div>
          <div className="room" style={{ left: "61%", top: "5%", width: "37%", height: "56%" }}><span>MEETING ROOM</span></div>
          <div className="room" style={{ left: "61%", top: "66%", width: "37%", height: "29%" }}><span>APPROVAL DESK</span></div>
          <div className="table" style={{ left: `${TABLES[0].x - TABLES[0].rx}%`, top: `${TABLES[0].y - TABLES[0].ry}%`, width: `${TABLES[0].rx * 2}%`, height: `${TABLES[0].ry * 2}%` }} />
          <div className="desk" style={{ left: "72.5%", top: "72%", width: "14%" }} />
          {agents.map((a, i) => { const d = deskPos(i); return <div key={a.id} className="desk" style={{ left: `${d.x - 4.5}%`, top: `${d.y - 9}%` }} />; })}
          {[[4, 88], [54, 9], [95, 56], [63, 90]].map(([x, y], i) => <div key={i} className="plant" style={{ left: `${x}%`, top: `${y}%` }} />)}
          {meetings.length > 0 && <div style={{ position: "absolute", left: "79.5%", top: "56%", transform: "translateX(-50%)", fontSize: 11, fontWeight: 800, whiteSpace: "nowrap" }} className="pill info">
            {meetings[0].title}{meetings[0].status === "paused" && " · paused"}</div>}
          {agents.map((a) => {
            const st: OfficeStatus = office[a.id] ?? { state: "idle", since: 0 };
            const p = positions[a.id];
            const fresh = Date.now() - st.since < 9000;
            return (
              <div key={a.id} className={`agent-pin ${st.state} ${p.x > 86 ? "edge-r" : p.x < 14 ? "edge-l" : ""}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} onClick={() => openChat(a)}
                title={`${a.name} - ${a.role}`}>
                {st.state === "thinking" && <div className="bubble"><span className="dots"><i /><i /><i /></span></div>}
                {st.state === "talking" && fresh && st.text && <div className="bubble">{st.text.slice(0, 90)}{st.text.length > 90 && "..."}</div>}
                {(st.state === "reviewing" || st.state === "browsing") && fresh && <div className="bubble">{st.text}</div>}
                <div className="ring"><AgentAvatar a={a} size={42} /></div>
                <div className="name">{a.name}</div>
                <div className="state">{STATE_LABEL[st.state]}</div>
              </div>
            );
          })}
          {!agents.length && <div className="empty" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
            <div><b>Your office is empty</b><button className="btn primary" onClick={() => nav.go("staff")}><Plus size={14} />Hire your first agent</button></div></div>}
        </div>
      </div>

      <div className="span-3 col" style={{ gap: 16 }}>
        <Kpi label="AI staff" value={agents.length} icon={<Bot size={18} />} bg="var(--grad-blue)" onClick={() => nav.go("staff")} />
        <Kpi label="Teams" value={db!.teams.length} icon={<UsersRound size={18} />} bg="var(--grad-mix)" onClick={() => nav.go("teams")} />
        <Kpi label="Waiting for approval" value={pending.length} icon={<ClipboardCheck size={18} />} bg="var(--grad-brand)" onClick={() => nav.go("approvals")} />
        <Kpi label="AI cost today" value={money(costToday)} icon={<DollarSign size={18} />} bg="linear-gradient(135deg,#2fd68a,#1b75bc)" onClick={() => nav.go("usage")} />
      </div>

      <div className="card span-5">
        <h3>Activity</h3>
        <div className="feed">
          {activity.length === 0 && <div className="muted small">No activity yet. Start a chat with a team.</div>}
          {activity.map((it) => { const a = agents.find((x) => x.id === it.agentId); return (
            <div className="it" key={it.id}><AgentAvatar a={a} size={26} /><div className="grow">{it.text}</div><span className="faint tiny">{ago(it.ts)}</span></div>); })}
        </div>
      </div>
      <div className="card span-4">
        <h3>Teams</h3>
        <div className="col">
          {db!.teams.map((t) => (
            <div key={t.id} className="row" style={{ padding: 8, borderRadius: 12, background: "var(--panel-2)" }}>
              <div style={{ display: "flex" }}>{t.memberIds.slice(0, 4).map((id, i) => <div key={id} style={{ marginLeft: i ? -10 : 0 }}><AgentAvatar a={agents.find((x) => x.id === id)} size={28} /></div>)}</div>
              <div className="grow"><b>{t.name}</b><div className="tiny muted">{t.memberIds.length} members</div></div>
              <button className="btn sm" onClick={async () => { const c = await call("createConversation", { kind: "team", teamId: t.id }); nav.go("chat", { convId: c.id }); }}>
                <MessagesSquare size={13} />Meet</button>
            </div>))}
          {!db!.teams.length && <button className="btn" onClick={() => nav.go("teams")}><Plus size={14} />Create a team</button>}
        </div>
      </div>
      <div className="card span-3">
        <h3>Approval desk</h3>
        <div className="col">
          {pending.slice(0, 5).map((p) => (
            <div key={p.id} className="kcard" onClick={() => nav.go("approvals", { id: p.id })}>
              <b className="small">{p.title}</b><span className="tiny muted">{agents.find((a) => a.id === p.requestedBy)?.name} · {ago(p.createdAt)}</span></div>))}
          {!pending.length && <span className="muted small">Nothing waiting. 🎉</span>}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, icon, bg, onClick }: any) {
  return <div className="card kpi" style={{ cursor: "pointer" }} onClick={onClick}>
    <div className="ico" style={{ background: bg }}>{icon}</div><div className="l">{label}</div><div className="v">{value}</div></div>;
}

function deskPos(i: number) { const col = i % 4, row = Math.floor(i / 4); return { x: 9 + col * 13, y: 22 + row * 25 }; }

function layout(agents: Agent[], office: Record<string, OfficeStatus>, convs: { id: string; kind: string; status: string }[]) {
  const pos: Record<string, { x: number; y: number }> = {};
  const meetingConvs = convs.filter((c) => c.kind === "team" && (c.status === "running" || c.status === "paused")).map((c) => c.id);
  const byConv: Record<string, string[]> = {};
  agents.forEach((a, i) => {
    const st = office[a.id];
    const inMeeting = st && st.convId && meetingConvs.includes(st.convId) && ["meeting", "thinking", "talking"].includes(st.state);
    if (inMeeting) (byConv[st!.convId!] ??= []).push(a.id);
    else if (st?.state === "reviewing") pos[a.id] = { x: 79.5, y: 86 };
    else if (st?.state === "waiting") pos[a.id] = { x: 0, y: 0 };
    else { const d = deskPos(i); pos[a.id] = { x: d.x, y: d.y + 4 }; }
  });
  const waiting = agents.filter((a) => office[a.id]?.state === "waiting");
  waiting.forEach((a, i) => { pos[a.id] = { x: 66 + i * 6, y: 86 }; });
  Object.values(byConv).slice(0, 2).forEach((ids, ti) => {
    const t = TABLES[0];
    ids.forEach((id, k) => {
      const ang = (k / ids.length) * Math.PI * 2 - Math.PI / 2 + ti * 0.3;
      pos[id] = { x: t.x + Math.cos(ang) * t.rx * 2.05, y: t.y + Math.sin(ang) * t.ry * 1.45 };
    });
  });
  return pos;
}
