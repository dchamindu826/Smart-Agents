// "AI Factory" view: while an agent builds or renders, ~50 agent cursors swarm the board, drag selections,
// draw, assemble the artboard block by block and stream logs into terminals. Made to be recorded for marketing.
import { useEffect, useRef, useState } from "react";
import type { Agent, StudioJob } from "../../core/types";
import { AgentAvatar } from "../ui";

const COLORS = ["#ec2d7a", "#00aeef", "#8e44a5", "#19f5a0", "#ff8a3d", "#ffd23f", "#7c5cff", "#ff4d6d", "#2ee6d6", "#b4ff39"];
const ROLES = ["Layout", "Type", "Color", "Motion", "Voice", "SFX", "Render", "QA", "Grade", "Light", "Copy", "Mask", "Rig", "Comp", "Edit", "Brand"];
type Cur = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; name: string; c: string; mode: number; t0: number; trail: [number, number][]; drag?: [number, number]; block?: number; fx: number; fy: number; ts: number; td: number; dw: number; arc: number; hit: boolean };
type Block = { x: number; y: number; w: number; h: number; kind: "bg" | "img" | "title" | "text" | "card" | "btn" | "logo" | "clip"; c: string };

function plan(kind: string): Block[] {
  // relative to artboard (0..1)
  const b: Block[] = [{ x: 0, y: 0, w: 1, h: 1, kind: "bg", c: "#14101f" }, { x: 0, y: 0, w: 1, h: 0.42, kind: "img", c: "#8e44a5" },
    { x: 0.08, y: 0.05, w: 0.3, h: 0.04, kind: "logo", c: "#fff" }, { x: 0.08, y: 0.47, w: 0.84, h: 0.08, kind: "title", c: "#fff" },
    { x: 0.08, y: 0.56, w: 0.6, h: 0.08, kind: "title", c: "#ec2d7a" }, { x: 0.08, y: 0.67, w: 0.8, h: 0.025, kind: "text", c: "#aab" },
    { x: 0.08, y: 0.705, w: 0.6, h: 0.025, kind: "text", c: "#aab" }, { x: 0.08, y: 0.76, w: 0.26, h: 0.08, kind: "card", c: "#00aeef" },
    { x: 0.37, y: 0.76, w: 0.26, h: 0.08, kind: "card", c: "#8e44a5" }, { x: 0.66, y: 0.76, w: 0.26, h: 0.08, kind: "card", c: "#ec2d7a" },
    { x: 0.08, y: 0.88, w: 0.84, h: 0.07, kind: "btn", c: "#ec2d7a" }];
  return kind === "video" ? b.map((x) => (x.kind === "img" ? { ...x, h: 0.36 } : x)) : b;
}

export default function Factory({ job, agent, agents }: { job: StudioJob; agent?: Agent; agents: Agent[] }) {
  const wrap = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [logs2, setLogs2] = useState<string[]>([]);
  const last = job.steps[job.steps.length - 1];
  const dur = Number(/\(([\d.]+)s\)/.exec(last?.text ?? "")?.[1] ?? 0);
  const expected = job.kind === "video" ? Math.max(20, dur * 3.6 + 15) : 10;
  const [pct, setPct] = useState(0);

  // terminal streams: real steps + machine logs
  useEffect(() => {
    let f = 0, alive = true;
    const pad = (n: number, l = 4) => String(n).padStart(l, "0");
    const frames = Math.round((dur || 10) * 30);
    const gen = () => {
      f++;
      const r = Math.random(), ag = agents[f % Math.max(1, agents.length)]?.name ?? "Agent";
      if (job.kind === "video" && r < 0.35) { const fr = Math.min(frames, Math.round(frames * Math.min(1, f / (expected * 9)))); const p = Math.round((fr / frames) * 20);
        return `render  frame ${pad(fr)}/${pad(frames)}  ${"▓".repeat(p)}${"░".repeat(20 - p)}`; }
      const L = [`[layout] ${ROLES[f % 16].toLowerCase()} pass ${pad(f % 97, 2)} ✓`, `[gpu] composite layer ${f % 23} → 1080x${job.kind === "video" ? 1920 : 1350}`,
        `[sfx] cue ${["impact", "whoosh", "pop", "riser", "glitch", "swoosh"][f % 6]} @ ${((f * 0.37) % (dur || 10)).toFixed(2)}s`,
        `[voice] line ${pad(f % 14, 2)} aligned · ${(0.6 + (f % 9) * 0.17).toFixed(2)}s`, `[qa] contrast ${(4.5 + (f % 30) / 10).toFixed(1)}:1 ✓  safe-zone ✓`,
        `[motion] smear v=${(800 + f * 37) % 9000}px/s blur ${(f % 14)}px`, `[agent:${ag}] ${["placing headline", "tuning kerning", "checking brand colours", "syncing beat", "masking image", "aligning grid"][f % 6]}`,
        `[ffmpeg] h264 crf 18 · ${(28 + (f % 9)).toFixed(0)} fps · ${(f * 0.8).toFixed(0)} kB`, `[color] grade lift ${(f % 7) / 100} gamma ${(1 + (f % 5) / 50).toFixed(2)}`];
      return L[Math.floor(Math.random() * L.length)];
    };
    const tick = () => {
      if (!alive) return;
      setLogs((l) => [...l.slice(-40), gen()]);
      if (Math.random() < 0.55) setLogs2((l) => [...l.slice(-24), gen()]);
      setPct(Math.min(97, ((Date.now() - (last?.ts ?? Date.now())) / 1000 / expected) * 100));
      setTimeout(tick, 70 + Math.random() * 140);
    };
    tick();
    return () => { alive = false; };
  }, [job.id, last?.id]);

  // the swarm
  useEffect(() => {
    const canvas = cv.current!, ctx = canvas.getContext("2d")!;
    let W = 0, H = 0, raf = 0;
    const resize = () => { W = canvas.width = wrap.current!.clientWidth; H = canvas.height = wrap.current!.clientHeight; };
    resize(); const ro = new ResizeObserver(resize); ro.observe(wrap.current!);
    const names = [...agents.map((a) => a.name), ...Array.from({ length: 50 }, (_, i) => `${ROLES[i % 16]}-${String(i + 1).padStart(2, "0")}`)].slice(0, 50);
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const curs: Cur[] = names.map((n, i) => ({ x: rnd(0, W), y: rnd(0, H), vx: 0, vy: 0, tx: rnd(0, W), ty: rnd(0, H), name: n, c: COLORS[i % COLORS.length], mode: i < 11 ? 1 : 0, t0: 0, trail: [], block: i < 11 ? i : undefined, fx: 0, fy: 0, ts: -10, td: 1, dw: rnd(0, 2), arc: 0, hit: true }));
    const blocks = plan(job.kind);
    const built: number[] = blocks.map(() => -1);      // time each block finished
    const ripples: { x: number; y: number; t: number; c: string }[] = [];
    const strokes: { pts: [number, number][]; c: string; t: number }[] = [];
    const packets: { a: [number, number]; b: [number, number]; t: number; c: string }[] = [];
    let cycle = performance.now();
    const art = () => { const h = H * 0.78, w = job.kind === "video" ? h * 9 / 16 : h * 4 / 5; return { x: (W - w) / 2, y: H * 0.08, w, h }; };

    const draw = (now: number) => {
      const t = now / 1000, A = art();
      ctx.clearRect(0, 0, W, H);
      // artboard frame
      ctx.save(); ctx.shadowColor = "#ec2d7a55"; ctx.shadowBlur = 40; ctx.fillStyle = "#0c0a14"; ctx.fillRect(A.x, A.y, A.w, A.h); ctx.restore();
      ctx.strokeStyle = "#ffffff22"; ctx.setLineDash([6, 6]); ctx.strokeRect(A.x - 0.5, A.y - 0.5, A.w + 1, A.h + 1); ctx.setLineDash([]);
      // rebuild every 16s so the show keeps going
      if ((now - cycle) / 1000 > 16) { cycle = now; built.fill(-1); }
      const ct = (now - cycle) / 1000;
      blocks.forEach((b, i) => {
        const bx = A.x + b.x * A.w, by = A.y + b.y * A.h, bw = b.w * A.w, bh = b.h * A.h;
        const start = i * 1.05, k = Math.max(0, Math.min(1, (ct - start) / 0.9));
        if (k <= 0) return;
        if (k >= 1 && built[i] < 0) { built[i] = ct; ripples.push({ x: bx + bw, y: by + bh, t, c: b.c }); }
        ctx.save(); ctx.globalAlpha = b.kind === "bg" ? 1 : 0.95;
        const w2 = bw * k;
        if (b.kind === "bg") { const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh); g.addColorStop(0, "#1b1030"); g.addColorStop(1, "#06060c"); ctx.fillStyle = g; ctx.fillRect(bx, by, w2, bh); }
        else if (b.kind === "img") { const g = ctx.createRadialGradient(bx + bw * 0.5, by + bh * 0.5, 4, bx + bw * 0.5, by + bh * 0.5, bw * 0.7);
          g.addColorStop(0, "#ec2d7a"); g.addColorStop(0.5, "#8e44a5"); g.addColorStop(1, "#14101f"); ctx.fillStyle = g; ctx.fillRect(bx, by, w2, bh);
          for (let s = 0; s < 18; s++) { ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * Math.abs(Math.sin(t * 2 + s))})`; ctx.fillRect(bx + ((s * 53) % Math.max(1, w2)), by + ((s * 97) % bh), 2, 2); } }
        else if (b.kind === "title" || b.kind === "text") { ctx.fillStyle = b.c; const r = b.kind === "title" ? 6 : 3; roundRect(ctx, bx, by, w2, bh, r); }
        else if (b.kind === "card") { ctx.fillStyle = "#ffffff12"; roundRect(ctx, bx, by, w2, bh, 8); ctx.strokeStyle = b.c; ctx.lineWidth = 1.5; ctx.strokeRect(bx + 1, by + 1, w2 - 2, bh - 2); }
        else if (b.kind === "btn") { const g = ctx.createLinearGradient(bx, by, bx + bw, by); g.addColorStop(0, "#ec2d7a"); g.addColorStop(1, "#8e44a5"); ctx.fillStyle = g; roundRect(ctx, bx, by, w2, bh, bh / 2); }
        else if (b.kind === "logo") { ctx.fillStyle = "#fff"; roundRect(ctx, bx, by, bh, bh, 6); ctx.fillStyle = "#ffffffcc"; roundRect(ctx, bx + bh * 1.3, by + bh * 0.25, (w2 - bh * 1.3) * k, bh * 0.5, 3); }
        if (k < 1) { ctx.strokeStyle = "#fff"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.strokeRect(bx, by, bw, bh); ctx.setLineDash([]); }
        ctx.restore();
      });
      // video timeline under the artboard
      if (job.kind === "video") {
        const ty = A.y + A.h + 14, tw = Math.min(W * 0.7, 900), tx = (W - tw) / 2;
        ["#ec2d7a", "#00aeef", "#8e44a5"].forEach((c, r) => { ctx.fillStyle = "#ffffff10"; ctx.fillRect(tx, ty + r * 14, tw, 10);
          for (let s = 0; s < 12; s++) { const k = Math.max(0, Math.min(1, (ct - s * 0.9 - r * 0.4) / 0.6)); if (k > 0) { ctx.fillStyle = c; ctx.fillRect(tx + s * (tw / 12) + 2, ty + r * 14, (tw / 12 - 4) * k, 10); } } });
        const ph = tx + ((ct / 16) % 1) * tw; ctx.fillStyle = "#ff4d6d"; ctx.fillRect(ph, ty - 4, 2, 48);
      }
      // strokes & packets
      for (let i = strokes.length - 1; i >= 0; i--) { const s = strokes[i], age = t - s.t; if (age > 1.8) { strokes.splice(i, 1); continue; }
        ctx.strokeStyle = s.c; ctx.globalAlpha = 1 - age / 1.8; ctx.lineWidth = 2; ctx.beginPath(); s.pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.globalAlpha = 1; }
      if (Math.random() < 0.08) { const a = curs[Math.floor(Math.random() * curs.length)]; packets.push({ a: [a.x, a.y], b: [A.x + Math.random() * A.w, A.y + Math.random() * A.h], t, c: a.c }); }
      for (let i = packets.length - 1; i >= 0; i--) { const p = packets[i], k = (t - p.t) / 0.7; if (k > 1) { packets.splice(i, 1); continue; }
        const px = p.a[0] + (p.b[0] - p.a[0]) * k, py = p.a[1] + (p.b[1] - p.a[1]) * k, k0 = Math.max(0, k - 0.12);
        ctx.strokeStyle = p.c + "88"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.a[0] + (p.b[0] - p.a[0]) * k0, p.a[1] + (p.b[1] - p.a[1]) * k0); ctx.lineTo(px, py); ctx.stroke();
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.a[0] + (p.b[0] - p.a[0]) * k, p.a[1] + (p.b[1] - p.a[1]) * k, 2.5, 0, 7); ctx.fill(); }
      // cursors
      curs.forEach((c, i) => {
        if (c.block !== undefined) {               // builders chase their block
          const b = blocks[c.block % blocks.length], start = (c.block % blocks.length) * 1.05;
          const k = Math.max(0, Math.min(1, (ct - start) / 0.9));
          c.tx = A.x + (b.x + b.w * (k > 0 ? k : 0)) * A.w; c.ty = A.y + (b.y + b.h * (k > 0 ? k : 0.0)) * A.h;
          if (k > 0 && k < 1) c.drag = [A.x + b.x * A.w, A.y + b.y * A.h]; else c.drag = undefined;
        } else if (t > c.ts + c.td + c.dw) {   // human rhythm: move, arrive, pause, act
          c.t0 = t; c.mode = Math.random(); c.fx = c.x; c.fy = c.y; c.ts = t; c.hit = false;
          c.dw = rnd(0.4, 2.4); c.arc = rnd(-60, 60);
          const short = c.mode < 0.25 || c.mode > 0.85;
          if (short) { c.tx = Math.max(10, Math.min(W - 10, c.x + rnd(-130, 130))); c.ty = Math.max(10, Math.min(H - 10, c.y + rnd(-90, 90))); }
          else { const inArt = Math.random() < 0.6; c.tx = inArt ? A.x + Math.random() * A.w : Math.random() * W; c.ty = inArt ? A.y + Math.random() * A.h : Math.random() * H; }
          c.td = Math.max(0.35, Math.min(1.6, Math.hypot(c.tx - c.x, c.ty - c.y) / rnd(380, 620)));
          c.drag = c.mode < 0.25 ? [c.x, c.y] : undefined;
          if (c.mode > 0.85) strokes.push({ pts: [], c: c.c, t, who: i } as any);
        }
        if (c.block !== undefined) { const ax = (c.tx - c.x) * 0.035 - c.vx * 0.3, ay = (c.ty - c.y) * 0.035 - c.vy * 0.3; c.vx += ax; c.vy += ay; c.x += c.vx; c.y += c.vy; }
        else {
          const k = Math.min(1, (t - c.ts) / c.td), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          const dx = c.tx - c.fx, dy = c.ty - c.fy, L = Math.hypot(dx, dy) || 1, bend = Math.sin(Math.PI * e) * c.arc;
          c.x = c.fx + dx * e - (dy / L) * bend; c.y = c.fy + dy * e + (dx / L) * bend;
          if (k >= 1 && !c.hit) { c.hit = true; if (Math.random() < 0.6) ripples.push({ x: c.x, y: c.y, t, c: c.c }); if (c.mode >= 0.25) c.drag = undefined; }
        }
        if (c.mode > 0.85 && c.block === undefined) { const st = strokes.find((x: any) => x.who === i && t - x.t < 1.2); if (st && st.pts.length < 60) st.pts.push([c.x + Math.sin(t * 25 + i) * 6, c.y + Math.cos(t * 19 + i) * 6]); }
        if (c.drag) { ctx.strokeStyle = c.c; ctx.fillStyle = c.c + "18"; ctx.lineWidth = 1.3; const [dx, dy] = c.drag;
          ctx.fillRect(Math.min(dx, c.x), Math.min(dy, c.y), Math.abs(c.x - dx), Math.abs(c.y - dy)); ctx.strokeRect(Math.min(dx, c.x), Math.min(dy, c.y), Math.abs(c.x - dx), Math.abs(c.y - dy)); }
        // arrow + label
        ctx.save(); ctx.translate(c.x, c.y);
        ctx.fillStyle = c.c; ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.5, 13); ctx.lineTo(8, 20); ctx.lineTo(10.5, 19); ctx.lineTo(7, 12); ctx.lineTo(12.5, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
        if (i < 26 || c.block !== undefined) { ctx.font = "600 10px 'Plus Jakarta Sans', sans-serif"; const tw = ctx.measureText(c.name).width + 10;
          ctx.fillStyle = c.c; roundRect(ctx, 11, 17, tw, 16, 8); ctx.fillStyle = "#08080c"; ctx.fillText(c.name, 16, 28.5); }
        ctx.restore();
      });
      for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i], k = (t - r.t) / 0.5; if (k > 1) { ripples.splice(i, 1); continue; }
        ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(r.x, r.y, 4 + k * 22, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [job.id, job.kind, agents.length]);

  return (
    <div className="fx" ref={wrap}>
      <canvas ref={cv} />
      <div className="fx-hud"><span className="fx-dot" /><b>AI FACTORY</b><span>50 agents online</span><span>·</span><AgentAvatar a={agent} size={18} /><span>{agent?.name}: {last?.text}</span>
        <span className="fx-pct">{pct.toFixed(0)}%</span><i style={{ width: `${pct}%` }} /></div>
      <div className="fx-term a"><div className="fx-th">render.log</div>{logs.slice(-16).map((l, i) => <div key={i}>{l}</div>)}</div>
      <div className="fx-term b"><div className="fx-th">agents.log</div>{logs2.slice(-10).map((l, i) => <div key={i}>{l}</div>)}</div>
    </div>
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (w <= 0 || h <= 0) return; r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill();
}
