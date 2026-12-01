// Usage & cost: tokens and spend by day, model, provider and agent, with date-range filters.
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Coins, Cpu, Hash, TrendingUp } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { money, num } from "../ui";

const COLORS = ["#ec2d7a", "#00aeef", "#8e44a5", "#1b75bc", "#ffb84d", "#2fd68a", "#7c8cff", "#ff7a3d", "#c2318f", "#00d1c1"];
const DAY = 86400000;
type Range = "today" | "7d" | "30d" | "month" | "all" | "custom";

export default function UsagePage({ nav: _ }: { nav: Nav }) {
  const { db } = useCore();
  const [range, setRange] = useState<Range>("7d");
  const [from, setFrom] = useState(new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [prov, setProv] = useState("all");
  const [agent, setAgent] = useState("all");

  const [start, end] = useMemo(() => {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const now = Date.now() + 1;
    switch (range) {
      case "today": return [t0.getTime(), now];
      case "7d": return [t0.getTime() - 6 * DAY, now];
      case "30d": return [t0.getTime() - 29 * DAY, now];
      case "month": return [new Date(t0.getFullYear(), t0.getMonth(), 1).getTime(), now];
      case "all": return [0, now];
      case "custom": return [new Date(from).getTime(), new Date(to).getTime() + DAY];
    }
  }, [range, from, to]);

  const rows = db!.usage.filter((u) => u.ts >= start && u.ts < end && (prov === "all" || u.providerId === prov) && (agent === "all" || u.agentId === agent));
  const total = rows.reduce((a, u) => ({ cost: a.cost + u.cost, input: a.input + u.input, output: a.output + u.output }), { cost: 0, input: 0, output: 0 });
  const pname = (id: string) => db!.providers.find((p) => p.id === id)?.name ?? id;
  const aname = (id?: string) => db!.agents.find((a) => a.id === id)?.name ?? "System";

  const group = <K extends string>(key: (u: typeof rows[0]) => K) => {
    const m = new Map<K, { cost: number; input: number; output: number; calls: number }>();
    for (const u of rows) { const k = key(u); const g = m.get(k) ?? { cost: 0, input: 0, output: 0, calls: 0 }; g.cost += u.cost; g.input += u.input; g.output += u.output; g.calls++; m.set(k, g); }
    return [...m.entries()].map(([k, v]) => ({ name: k, ...v, tokens: v.input + v.output })).sort((a, b) => b.tokens - a.tokens);
  };
  const byModel = group((u) => u.model);
  const byAgent = group((u) => aname(u.agentId));
  const byProvider = group((u) => pname(u.providerId));
  const byPurpose = group((u) => u.purpose);

  // per-day series (hourly for "today")
  const hourly = range === "today";
  const buckets: { label: string; ts: number; cost: number; input: number; output: number }[] = [];
  const step = hourly ? 3600000 : DAY;
  const firstTs = range === "all" && rows.length ? new Date(new Date(rows[0].ts).toDateString()).getTime() : start;
  for (let t = firstTs; t < Math.min(end, Date.now() + 1) && buckets.length < 400; t += step)
    buckets.push({ label: hourly ? `${new Date(t).getHours()}:00` : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" }), ts: t, cost: 0, input: 0, output: 0 });
  for (const u of rows) { const b = buckets[Math.floor((u.ts - firstTs) / step)]; if (b) { b.cost += u.cost; b.input += u.input; b.output += u.output; } }
  const series = buckets.map((b) => ({ ...b, cost: +b.cost.toFixed(5) }));
  const noPrices = byModel.some((m) => !db!.settings.prices[m.name] && m.tokens > 0);
  const tip = { contentStyle: { background: "var(--panel)", border: "1px solid var(--border-2)", borderRadius: 12 }, labelStyle: { color: "var(--text)" } };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="tabs">{([["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["month", "This month"], ["all", "All time"], ["custom", "Custom"]] as const).map(([k, l]) =>
          <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>)}</div>
        {range === "custom" && <><input type="date" className="input" style={{ width: 160 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="muted">to</span><input type="date" className="input" style={{ width: 160 }} value={to} onChange={(e) => setTo(e.target.value)} /></>}
        <select className="input right" style={{ width: 200 }} value={prov} onChange={(e) => setProv(e.target.value)}>
          <option value="all">All providers</option>{db!.providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select className="input" style={{ width: 180 }} value={agent} onChange={(e) => setAgent(e.target.value)}>
          <option value="all">All agents</option>{db!.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      </div>
      {noPrices && <div className="card small" style={{ borderColor: "var(--warn)" }}>Some models have no price yet, so their cost shows as $0. Set prices per model in <b>Setup</b>.</div>}
      <div className="bento">
        {[["Total cost", money(total.cost), Coins, "var(--grad-brand)"], ["Tokens", num(total.input + total.output), Hash, "var(--grad-blue)"],
          ["Input / output", `${num(total.input)} / ${num(total.output)}`, Cpu, "var(--grad-mix)"],
          ["Calls", num(rows.length), TrendingUp, "linear-gradient(135deg,#2fd68a,#1b75bc)"]].map(([l, v, I, bg]: any) => (
          <div key={l} className="card kpi span-3"><div className="ico" style={{ background: bg }}><I size={18} /></div><div className="l">{l}</div><div className="v">{v}</div></div>))}

        <div className="card span-8"><h3>Cost and tokens over time <span className="muted small">{hourly ? "by hour" : "by day"}</span></h3>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={series} margin={{ left: 0, right: 10 }}>
              <defs><linearGradient id="gIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#00aeef" stopOpacity={.5} /><stop offset="1" stopColor="#00aeef" stopOpacity={0} /></linearGradient>
                <linearGradient id="gOut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ec2d7a" stopOpacity={.5} /><stop offset="1" stopColor="#ec2d7a" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="label" stroke="var(--faint)" fontSize={11} /><YAxis stroke="var(--faint)" fontSize={11} tickFormatter={num} />
              <Tooltip {...tip} formatter={(v: any) => num(v)} /><Legend />
              <Area isAnimationActive={false} type="monotone" dataKey="input" name="Input tokens" stroke="#00aeef" fill="url(#gIn)" strokeWidth={2} />
              <Area isAnimationActive={false} type="monotone" dataKey="output" name="Output tokens" stroke="#ec2d7a" fill="url(#gOut)" strokeWidth={2} />
            </AreaChart></ResponsiveContainer></div>

        <div className="card span-4"><h3>Spend by model</h3>
          {byModel.length ? <ResponsiveContainer width="100%" height={260}>
            <PieChart><Pie isAnimationActive={false} data={byModel} dataKey={total.cost > 0 ? "cost" : "tokens"} nameKey="name" innerRadius={58} outerRadius={95} paddingAngle={3} stroke="none">
              {byModel.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie>
              <Tooltip {...tip} formatter={(v: any) => total.cost > 0 ? money(v) : `${num(v)} tokens`} /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart>
          </ResponsiveContainer> : <div className="empty small">No usage in this range.</div>}</div>

        <div className="card span-6"><h3>Daily cost</h3>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="label" stroke="var(--faint)" fontSize={11} />
              <YAxis stroke="var(--faint)" fontSize={11} tickFormatter={(v) => `$${v}`} /><Tooltip {...tip} formatter={(v: any) => money(v)} />
              <Bar isAnimationActive={false} dataKey="cost" name="Cost" radius={[8, 8, 0, 0]} fill="#8e44a5" /></BarChart></ResponsiveContainer></div>

        <div className="card span-6"><h3>Tokens by agent</h3>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={byAgent} layout="vertical" margin={{ left: 20 }}><CartesianGrid stroke="var(--border)" horizontal={false} />
              <XAxis type="number" stroke="var(--faint)" fontSize={11} tickFormatter={num} /><YAxis type="category" dataKey="name" stroke="var(--faint)" fontSize={12} width={80} />
              <Tooltip {...tip} formatter={(v: any) => num(v)} /><Bar isAnimationActive={false} dataKey="input" stackId="a" name="Input" fill="#00aeef" /><Bar isAnimationActive={false} dataKey="output" stackId="a" name="Output" fill="#ec2d7a" radius={[0, 8, 8, 0]} /></BarChart>
          </ResponsiveContainer></div>

        <div className="card span-4"><h3>By provider</h3>
          {byProvider.length ? <ResponsiveContainer width="100%" height={220}>
            <PieChart><Pie isAnimationActive={false} data={byProvider} dataKey="tokens" nameKey="name" outerRadius={80} stroke="none">{byProvider.map((_, i) => <Cell key={i} fill={COLORS[(i + 3) % COLORS.length]} />)}</Pie>
              <Tooltip {...tip} formatter={(v: any) => `${num(v)} tokens`} /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer> : <div className="empty small">-</div>}</div>
        <div className="card span-8"><h3>Models</h3>
          <table className="table"><thead><tr><th>MODEL</th><th>CALLS</th><th>INPUT</th><th>OUTPUT</th><th>PRICE / 1M (IN/OUT)</th><th>COST</th></tr></thead>
            <tbody>{byModel.map((m) => { const p = db!.settings.prices[m.name]; return (
              <tr key={m.name}><td><code>{m.name}</code></td><td>{m.calls}</td><td>{num(m.input)}</td><td>{num(m.output)}</td>
                <td className="muted">{p ? `$${p.input} / $${p.output}` : "not set"}</td><td><b>{money(m.cost)}</b></td></tr>); })}</tbody></table>
          <div className="row wrap tiny muted" style={{ marginTop: 10 }}>{byPurpose.map((p) => <span key={p.name} className="chip">{p.name}: {p.calls} calls · {num(p.tokens)} tokens</span>)}</div>
        </div>
      </div>
    </div>
  );
}
