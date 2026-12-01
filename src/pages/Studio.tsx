// Studio gallery: every post and video the agents produced, with live status.
import { useState } from "react";
import { Film, Image as ImageIcon, MonitorPlay } from "lucide-react";
import { useCore } from "../core";
import { api } from "../api";
import type { Nav } from "../App";
import { AgentAvatar, ago } from "../ui";

export default function StudioPage({ nav: _ }: { nav: Nav }) {
  const { db } = useCore();
  const [f, setF] = useState<"all" | "post" | "video">("all");
  const jobs = db!.studio.filter((j) => f === "all" || j.kind === f);
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row"><div className="tabs">{(["all", "post", "video"] as const).map((k) => <button key={k} className={f === k ? "on" : ""} onClick={() => setF(k)}>
        {k === "all" ? "All" : k === "post" ? "Posts" : "Videos"}</button>)}</div>
        <span className="muted small right">Click any work to open the live Studio window.</span></div>
      {!jobs.length && <div className="card empty"><b>No designs yet</b>Ask a team: "Make a boost post for our AI automation service" - the designer opens the Studio and you watch it being built.</div>}
      <div className="gallery">
        {jobs.map((j) => { const v = j.versions[j.versions.length - 1]; const a = db!.agents.find((x) => x.id === j.agentId); return (
          <div key={j.id} className="tile" onClick={() => api.openWindow("studio", j.id)}>
            {v?.preview ? <img src={v.preview} alt="" /> : <div style={{ aspectRatio: "4/5", display: "grid", placeItems: "center", background: "var(--panel-2)" }}>
              <span className="muted small"><MonitorPlay size={22} /><br />{j.status === "working" ? "in progress..." : "no render"}</span></div>}
            <div className="meta"><div className="row" style={{ gap: 6 }}>{j.kind === "video" ? <Film size={13} /> : <ImageIcon size={13} />}<b className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{j.title}</b></div>
              <div className="row tiny muted" style={{ marginTop: 6 }}><AgentAvatar a={a} size={18} />{a?.name}<span className={`pill right ${j.status === "approved" || j.status === "published" ? "ok" : j.status === "submitted" ? "warn" : "info"}`}>{j.status}</span></div>
              <div className="tiny faint" style={{ marginTop: 4 }}>{j.versions.length} versions · {ago(j.updatedAt)}</div></div>
          </div>); })}
      </div>
    </div>
  );
}
