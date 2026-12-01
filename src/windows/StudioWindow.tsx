// Live Studio: watch an agent build a design. Every layer, asset and step shown here is real output of the
// agent's tool calls; the animation replays the real layers in build order with the agent's cursor.
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, Download, FolderOpen, Layers, Play, RotateCcw, Square, ImageIcon, Search, Wand2, Film, CheckCircle2, AlertTriangle, Send } from "lucide-react";
import { useCore } from "../core";
import { api, fileUrl } from "../api";
import { AgentAvatar, ago } from "../ui";
import type { Agent, StudioJob, StudioStep, StudioVersion } from "../../core/types";
import { useRecorder } from "./recorder";
import Factory from "./Factory";

const STEP_ICON: Record<string, any> = { search: Search, image_search: ImageIcon, download: Download, generate: Wand2, render: Layers, video: Film,
  review: CheckCircle2, submit: Send, error: AlertTriangle, brief: Play, note: CheckCircle2, read: Search };

const LAYER_NAME = (tag: string, text: string, i: number, n: number) =>
  i === 0 ? "Background" : tag === "img" ? "Image" : tag === "svg" ? "Graphic" : text ? (text.length > 26 ? text.slice(0, 26) + "..." : text) : i >= n - 2 ? "Finish" : "Shape";

export default function StudioWindow({ jobId }: { jobId: string }) {
  const { db } = useCore();
  const job = db!.studio.find((j) => j.id === jobId);
  const rec = useRecorder(`studio-${(job?.title ?? "job").replace(/[^a-z0-9]+/gi, "-").slice(0, 40)}`);
  const [vIdx, setVIdx] = useState<number | null>(null);
  useEffect(() => { document.title = `Studio · ${job?.title ?? ""}`; }, [job?.title]);
  if (!job) return <div className="empty" style={{ marginTop: 120 }}><b>Studio job not found</b></div>;
  const agent = db!.agents.find((a) => a.id === job.agentId);
  const version = vIdx == null ? job.versions[job.versions.length - 1] : job.versions[vIdx];
  const lastStep = job.steps[job.steps.length - 1];
  // the factory shows while a render/voice/generation is running (step started, no result yet)
  const busy = job.status === "working" && !!lastStep && /^(Rendering|Recording|Timing|Generating|Template)/.test(lastStep.text);
  const reviewer = db!.agents.find((a) => a.id === job.steps.slice().reverse().find((s) => s.type === "review")?.agentId);

  return (
    <div className="studio">
      <header className="studio-top">
        <img src="./mark.svg" alt="" style={{ width: 34 }} />
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}><b className="st-title">{job.title}</b><span className={`pill ${job.status === "approved" || job.status === "published" ? "ok" : job.status === "submitted" ? "warn" : "info"}`}>{job.status}</span></div>
          <div className="tiny muted">{job.kind === "video" ? "Video" : "Post"} · {agent?.name} · {job.versions.length} version{job.versions.length === 1 ? "" : "s"} · {job.assets.length} assets · updated {ago(job.updatedAt)}</div>
        </div>
        <div className="row right">
          {job.versions.length > 1 && <div className="tabs">{job.versions.map((v, i) => <button key={v.id} className={(vIdx ?? job.versions.length - 1) === i ? "on" : ""} onClick={() => setVIdx(i)}>v{v.n}</button>)}</div>}
          {version && <button className="btn sm" onClick={() => api.openFile(version.mp4 ?? version.png ?? "")}><Download size={13} />Open</button>}
          {version && <button className="btn sm" onClick={() => api.showFile(version.mp4 ?? version.png ?? "")}><FolderOpen size={13} />Folder</button>}
          <button className={`btn sm ${rec.recording ? "danger" : ""}`} onClick={rec.toggle}>{rec.recording ? <><Square size={12} />Stop {rec.seconds}s</> : <><Circle size={12} fill="#fb7185" color="#fb7185" />Record</>}</button>
        </div>
      </header>
      <div className="studio-body">
        <aside className="st-left">
          <div className="st-h"><Layers size={14} />Layers</div>
          <LayerList version={version} />
          <div className="st-h" style={{ marginTop: 14 }}><ImageIcon size={14} />Assets</div>
          <div className="st-assets">{job.assets.map((a) => <div key={a.id} className="st-asset" title={`${a.rel}${a.credit ? ` · ${a.credit}` : ""}`}>
            {a.preview ? <img src={a.preview} alt="" /> : <ImageIcon size={16} />}<span>{a.name}</span></div>)}
            {!job.assets.length && <span className="tiny faint">No assets yet</span>}</div>
        </aside>
        <main className="st-board">
          {busy ? <Factory job={job} agent={agent} agents={db!.agents} />
            : version ? (version.kind === "video" ? <VideoEditor job={job} v={version} agent={agent} /> : <Artboard key={version.id} job={job} v={version} agent={agent} reviewer={reviewer} />)
            : <Gathering job={job} agent={agent} />}
        </main>
        <aside className="st-right">
          <div className="st-h">Live activity</div>
          <Steps job={job} />
        </aside>
      </div>
    </div>
  );
}

function LayerList({ version }: { version?: StudioVersion }) {
  const [shown, setShown] = useState(0);
  const [live, setLive] = useState<{ tag: string; text: string }[] | null>(null);
  useEffect(() => {
    setShown(0); setLive(null);
    const onReveal = (e: any) => setShown(e.detail);
    const onLayers = (e: any) => setLive(e.detail);
    window.addEventListener("sa-reveal", onReveal);
    window.addEventListener("sa-layers", onLayers);
    return () => { window.removeEventListener("sa-reveal", onReveal); window.removeEventListener("sa-layers", onLayers); };
  }, [version?.id]);
  if (!version) return <span className="tiny faint">Waiting for the first render</span>;
  const items = version.kind === "video" ? (version.cues ?? []).map((c) => ({ tag: "sfx", text: `${c.sfx} @ ${c.t}s` })) : live ?? version.outline;
  const n = version.kind === "video" ? items.length : shown;
  return <div className="st-layers">{items.slice(0, n || (version.kind === "video" ? items.length : 0)).map((l, i) => (
    <div key={i} className="st-layer" style={{ animationDelay: "0s" }}><span className="dot" />{version.kind === "video" ? l.text : LAYER_NAME(l.tag, l.text, i, items.length)}<span className="faint tiny right">{l.tag}</span></div>))}</div>;
}

function Steps({ job }: { job: StudioJob }) {
  const { db } = useCore();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [job.steps.length]);
  return (
    <div className="st-steps">
      {job.steps.map((s) => { const a = db!.agents.find((x) => x.id === s.agentId); const I = STEP_ICON[s.type] ?? Play; return (
        <div key={s.id} className={`st-step ${s.type}`}>
          <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
            {a ? <AgentAvatar a={a} size={24} /> : <div className="avatar" style={{ width: 24, height: 24, background: "var(--panel-3)" }}><I size={12} /></div>}
            <div className="grow"><div className="small"><b>{a?.name ?? "Directors"}</b> <span className="muted">{s.text}</span></div>
              <div className="tiny faint">{new Date(s.ts).toLocaleTimeString()}</div></div>
            <I size={14} className="muted" />
          </div>
          {s.image && <img src={s.image} alt="" className="st-step-img" />}
        </div>); })}
      <div ref={end} />
    </div>
  );
}

function Gathering({ job, agent }: { job: StudioJob; agent?: Agent }) {
  return (
    <div className="st-gather">
      <div className="st-gather-title"><AgentAvatar a={agent} size={40} /><div><b>{agent?.name} is preparing the design</b>
        <div className="small muted">{job.steps[job.steps.length - 1]?.text}</div></div><span className="dots right"><i /><i /><i /></span></div>
      <div className="st-float">{job.assets.map((a, i) => a.preview && <img key={a.id} src={a.preview} alt="" style={{ animationDelay: `${i * 0.08}s`, transform: `rotate(${(i % 2 ? 1 : -1) * (2 + i)}deg)` }} />)}</div>
    </div>
  );
}

/** The design canvas with the build replay: the agent's cursor selects each real layer and reveals it. */
function Artboard({ job, v, agent, reviewer }: { job: StudioJob; v: StudioVersion; agent?: Agent; reviewer?: Agent }) {
  const { call } = useCore();
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<string>();
  const [scale, setScale] = useState(0.5);
  const [cursor, setCursor] = useState({ x: -60, y: 40, click: 0 });
  const [rcursor, setRcursor] = useState({ x: 2000, y: 2000, on: false });
  const [sel, setSel] = useState<{ x: number; y: number; w: number; h: number; label: string } | null>(null);
  const [pins, setPins] = useState<{ x: number; y: number; text: string }[]>([]);
  const [phase, setPhase] = useState("building");
  const [run, setRun] = useState(0);

  useEffect(() => { call("studioPreview", job.id, v.id).then((r: any) => r && setDoc(r.doc)); }, [v.id]);
  useEffect(() => {
    const fit = () => { const el = wrap.current; if (!el) return; setScale(Math.min((el.clientWidth - 80) / v.width, (el.clientHeight - 80) / v.height)); };
    fit(); const ro = new ResizeObserver(fit); if (wrap.current) ro.observe(wrap.current); return () => ro.disconnect();
  }, [v.width, v.height]);

  const replay = async () => {
    const f = frame.current; const d = f?.contentDocument; if (!d) return;
    const w = f!.contentWindow as any;
    try { await w.__ready; w.__seek?.(1e6); } catch { /* preview without kit */ }
    const kids = (el: Element) => [...el.children].filter((e) => !["STYLE", "SCRIPT"].includes(e.tagName)) as HTMLElement[];
    let els = kids(d.querySelector("#canvas")!);
    // templates wrap the whole design in one root (#t): descend to its real layers
    while (els.length === 1 && kids(els[0]).length > 1) els = kids(els[0]);
    window.dispatchEvent(new CustomEvent("sa-layers", { detail: els.map((e) => ({ tag: e.tagName.toLowerCase(), text: (e.innerText || "").trim().replace(/\s+/g, " ") })) }));
    els.forEach((e) => { e.style.transition = "none"; e.style.opacity = "0"; });
    setPins([]); setPhase("building"); window.dispatchEvent(new CustomEvent("sa-reveal", { detail: 0 }));
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < els.length; i++) {
      const e = els[i]; const r = e.getBoundingClientRect();
      const big = r.width >= v.width * 0.9 && r.height >= v.height * 0.9;
      const label = big ? (i === 0 ? "Background" : "Overlay") : e.tagName === "IMG" ? "Image" : (e.innerText || "").trim().slice(0, 24) || "Shape";
      if (!big && r.width > 4 && r.height > 4) {
        setCursor({ x: r.x + Math.min(r.width, 60), y: r.y + Math.min(r.height, 40), click: 0 });
        await sleep(420);
        setSel({ x: r.x, y: r.y, w: r.width, h: r.height, label });
        setCursor((c) => ({ ...c, click: c.click + 1 }));
        await sleep(160);
      }
      e.style.transition = big ? "opacity .5s ease" : "opacity .45s ease, clip-path .55s cubic-bezier(.6,0,.2,1)";
      if (!big) e.style.clipPath = "inset(0 100% 0 0)";
      requestAnimationFrame(() => { e.style.opacity = ""; e.style.clipPath = "inset(0 0 0 0)"; });
      window.dispatchEvent(new CustomEvent("sa-reveal", { detail: i + 1 }));
      await sleep(big ? 260 : 420);
    }
    setSel(null); setPhase("review");
    els.forEach((e) => { e.style.clipPath = ""; });
    // the reviewer walks over the QA findings / review
    const notes = v.issues.slice(0, 4).map((x: any) => x.problem);
    const review = job.steps.filter((s) => s.type === "review").map((s) => s.text);
    const all = [...notes, ...review].slice(0, 4);
    if (all.length) {
      setRcursor({ x: v.width * 0.9, y: v.height * 0.1, on: true });
      for (let i = 0; i < all.length; i++) {
        const p = { x: v.width * (0.25 + 0.5 * ((i * 37) % 10) / 10), y: v.height * (0.2 + 0.6 * i / Math.max(1, all.length)), text: all[i] };
        setRcursor({ ...p, on: true }); await sleep(700);
        setPins((ps) => [...ps, p]); await sleep(400);
      }
    }
    setPhase("done");
  };

  const s = scale;
  return (
    <div className="st-canvas" ref={wrap}>
      <div className="st-art" style={{ width: v.width * s, height: v.height * s }}>
        {doc && <iframe ref={frame} title="design" srcDoc={doc} style={{ width: v.width, height: v.height, transform: `scale(${s})`, transformOrigin: "0 0" }}
          onLoad={() => setTimeout(replay, 300)} key={run} />}
        {sel && <div className="st-sel" style={{ left: sel.x * s, top: sel.y * s, width: sel.w * s, height: sel.h * s, ["--c" as any]: agent?.color }}>
          <span>{sel.label}</span><i className="h tl" /><i className="h tr" /><i className="h bl" /><i className="h br" /></div>}
        {pins.map((p, i) => <div key={i} className="st-pin" style={{ left: p.x * s, top: p.y * s, ["--c" as any]: reviewer?.color ?? "#fbbf24" }}><b>{i + 1}</b><span>{p.text}</span></div>)}
        <Cursor x={cursor.x * s} y={cursor.y * s} color={agent?.color ?? "#38c6ff"} name={agent?.name ?? "Agent"} click={cursor.click} />
        {rcursor.on && reviewer && <Cursor x={rcursor.x * s} y={rcursor.y * s} color={reviewer.color} name={reviewer.name} click={pins.length} />}
      </div>
      <div className="st-under">
        <span className="tiny muted">{v.width} x {v.height} · v{v.n} · {phase === "building" ? `${agent?.name} is building the layers...` : v.issues.length ? `${v.issues.length} QA notes` : "QA clean"}</span>
        <button className="btn sm ghost" onClick={() => setRun((r) => r + 1)}><RotateCcw size={13} />Replay build</button>
      </div>
    </div>
  );
}

function Cursor({ x, y, color, name, click }: { x: number; y: number; color: string; name: string; click: number }) {
  return (
    <div className="st-cursor" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 2 L20 11 L12 13 L9 21 Z" fill={color} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      <span style={{ background: color }}>{name}</span>
      <i key={click} className="ripple" style={{ borderColor: color }} />
    </div>
  );
}

/** Video job: player + editor-style timeline (video frames, sound effects, music, voice). */
function VideoEditor({ v, agent }: { job: StudioJob; v: StudioVersion; agent?: Agent }) {
  const vid = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const dur = v.duration ?? 10;
  useEffect(() => { const el = vid.current; if (!el) return; const h = () => setT(el.currentTime); el.addEventListener("timeupdate", h); return () => el.removeEventListener("timeupdate", h); }, [v.id]);
  const seek = (e: React.MouseEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); const x = Math.max(0, (e.clientX - r.left - 84) / (r.width - 84)); if (vid.current) vid.current.currentTime = x * dur; };
  const ticks = useMemo(() => Array.from({ length: Math.floor(dur) + 1 }, (_, i) => i), [dur]);
  return (
    <div className="st-video">
      <div className="st-player"><video ref={vid} src={fileUrl(v.mp4)} controls autoPlay loop style={{ aspectRatio: `${v.width}/${v.height}` }} /></div>
      <div className="st-timeline" onClick={seek}>
        <div className="st-ruler">{ticks.map((i) => <span key={i} style={{ left: `${(i / dur) * 100}%` }}>{i}s</span>)}</div>
        <div className="st-track"><label>Video</label><div className="st-lane frames">{(v.frames ?? []).map((f, i) => <img key={i} src={f} alt="" />)}</div></div>
        <div className="st-track"><label>SFX</label><div className="st-lane">{(v.cues ?? []).map((c, i) =>
          <i key={i} className="st-cue" style={{ left: `${(c.t / dur) * 100}%` }} title={`${c.sfx} @ ${c.t}s`}><b>{c.sfx}</b></i>)}</div></div>
        <div className="st-track"><label>Music</label><div className="st-lane"><div className="st-clip music">{v.music ?? "music"} bed · ducked under voice · -14 LUFS</div></div></div>
        {!!v.voice?.length && <div className="st-track"><label>Voice</label><div className="st-lane">{v.voice.map((x, i) =>
          <div key={i} className="st-clip voice" style={{ left: `${(x.t / dur) * 100}%`, width: `${Math.min(30, x.text.split(" ").length * 0.38 / dur * 100)}%` }}>{x.text}</div>)}</div></div>}
        <div className="st-playhead" style={{ left: `calc(84px + (100% - 84px) * ${t / dur})` }} />
      </div>
      <div className="tiny muted" style={{ textAlign: "center" }}>{agent?.name} · {v.width} x {v.height} · {dur}s · v{v.n}</div>
    </div>
  );
}
