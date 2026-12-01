// Browser hub: your own logged-in social pages inside the app. Agents can study a page,
// and operate it only through an action plan that you approve on the Approval Desk.
import { createElement, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, Plus, RotateCw, Wand2, X, Globe } from "lucide-react";
import { useCore } from "../core";
import { api } from "../api";
import type { Nav } from "../App";
import { Rich } from "./Chat";
import type { BrowserAction } from "../../core/types";

const ICON_BG: Record<string, string> = { facebook: "#1877f2", instagram: "linear-gradient(135deg,#f58529,#dd2a7b,#8134af)", tiktok: "#111", youtube: "#ff0000" };

// Injected into the page: list visible interactive elements and tag them with a number.
const EXTRACT = `(() => {
  const els = [...document.querySelectorAll('a,button,input,textarea,select,[role=button],[contenteditable=true]')]
    .filter(e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight * 3; }).slice(0, 250);
  return { text: document.body.innerText.slice(0, 20000), title: document.title, url: location.href,
    elements: els.map((e, i) => { e.setAttribute('data-sa-i', i);
      return { i, tag: e.tagName.toLowerCase() + (e.type ? ':' + e.type : ''),
        text: (e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || e.title || e.href || '').trim().slice(0, 80) }; }) };
})()`;

function actionScript(a: BrowserAction) {
  const sel = a.selector?.startsWith("#") ? `[data-sa-i="${a.selector.slice(1)}"]` : a.selector;
  const q = `document.querySelector(${JSON.stringify(sel ?? "")})`;
  switch (a.type) {
    case "click": return `(() => { const e = ${q}; if (!e) return 'not found'; e.scrollIntoView({block:'center'}); e.click(); return 'clicked'; })()`;
    case "type": return `(() => { const e = ${q}; if (!e) return 'not found'; e.focus();
      if (e.isContentEditable) { document.execCommand('insertText', false, ${JSON.stringify(a.text ?? "")}); return 'typed'; }
      const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')?.set; set ? set.call(e, ${JSON.stringify(a.text ?? "")}) : (e.value = ${JSON.stringify(a.text ?? "")});
      e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return 'typed'; })()`;
    case "scroll": return `(() => { window.scrollBy(0, ${a.amount ?? 600}); return 'scrolled'; })()`;
    default: return `'ok'`;
  }
}

export default function BrowserPage({ nav }: { nav: Nav }) {
  const { db, call, onExecute, toast } = useCore();
  const [siteId, setSiteId] = useState(db!.sites[0]?.id);
  const site = db!.sites.find((s) => s.id === siteId);
  const [url, setUrl] = useState(site?.url ?? "");
  const [agentId, setAgentId] = useState(db!.agents[0]?.id ?? "");
  const [question, setQuestion] = useState("");
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");
  const view = useRef<any>(null);

  useEffect(() => { setUrl(site?.url ?? ""); }, [siteId]);

  // run approved action plans in the page
  useEffect(() => onExecute(async (e) => {
    const wv = view.current;
    if (!wv || !api.desktop) { toast("Open the Browser in the desktop app to run approved actions", "error"); return; }
    const log: string[] = [];
    try {
      await wv.executeJavaScript(EXTRACT);
      for (const a of e.actions) {
        if (a.type === "navigate" && a.url) { wv.loadURL(a.url); await new Promise((r) => setTimeout(r, 3000)); log.push(`navigated to ${a.url}`); continue; }
        if (a.type === "wait") { await new Promise((r) => setTimeout(r, (a.amount ?? 2) * 1000)); continue; }
        log.push(`${a.type}: ${await wv.executeJavaScript(actionScript(a))}`);
        await new Promise((r) => setTimeout(r, 800));
      }
      call("reportActions", e.approvalId, log.join("; "));
      toast("Approved actions executed", "success");
    } catch (err: any) { call("reportActions", e.approvalId, `failed: ${err.message}`); }
  }), []);

  const grab = async () => {
    const wv = view.current;
    if (!api.desktop || !wv) throw new Error("The built-in browser works in the desktop app");
    const page = await wv.executeJavaScript(EXTRACT);
    const img = await wv.capturePage();
    const shot = img.resize({ width: 1100 }).toJPEG(70);
    return { page, screenshot: `data:image/jpeg;base64,${btoa(String.fromCharCode(...new Uint8Array(shot)))}` };
  };

  const study = async () => {
    setBusy("study"); setResult("");
    try { const { page, screenshot } = await grab();
      setResult(await call("studyPage", agentId, site?.name ?? "web", page.url, page.text, screenshot, question)); }
    catch (e: any) { toast(e.message, "error"); } finally { setBusy(""); }
  };
  const operate = async () => {
    setBusy("plan");
    try { const { page } = await grab();
      const item = await call("planActions", agentId, site?.id ?? "web", goal, page.text, page.elements);
      toast(item.kind === "access" ? "Access request sent to the Approval Desk" : "Action plan sent to the Approval Desk for your approval", "success");
      nav.go("approvals", { id: item.id }); }
    catch (e: any) { toast(e.message, "error"); } finally { setBusy(""); }
  };

  const agent = db!.agents.find((a) => a.id === agentId);
  const access = db!.access.find((x) => x.agentId === agentId && x.site === site?.id && x.until > Date.now());

  return (
    <div className="browser">
      <div className="bar">
        {db!.sites.map((s) => (
          <button key={s.id} className={`chip ${s.id === siteId ? "on" : ""}`} style={{ cursor: "pointer", padding: "5px 12px" }} onClick={() => setSiteId(s.id)}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: ICON_BG[s.id] ?? "var(--grad-blue)", display: "inline-block" }} />{s.name}
            {!["facebook", "instagram", "tiktok", "youtube"].includes(s.id) && <span onClick={(e) => { e.stopPropagation(); call("remove", "sites", s.id); }}><X size={11} /></span>}</button>))}
        <button className="chip" style={{ cursor: "pointer" }} onClick={() => { const name = prompt("Site name"); const u = name && prompt("URL", "https://"); if (name && u) call("upsert", "sites", { name, url: u }); }}><Plus size={12} />Add site</button>
      </div>
      <div className="bar">
        <button className="icon-btn" onClick={() => view.current?.goBack()}><ArrowLeft size={15} /></button>
        <button className="icon-btn" onClick={() => view.current?.goForward()}><ArrowRight size={15} /></button>
        <button className="icon-btn" onClick={() => view.current?.reload()}><RotateCw size={15} /></button>
        <input className="input grow" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && view.current?.loadURL(url)} />
      </div>
      <div className="view">
        {api.desktop ? createElement("webview", { ref: view, src: site?.url, partition: "persist:sa-social", allowpopups: "true",
          style: { flex: 1, display: "flex" }, key: siteId }) :
          <div className="empty" style={{ margin: "auto" }}><Globe size={40} /><b>The built-in browser runs in the desktop app</b>
            Log in to Facebook, Instagram, TikTok and YouTube once - the session stays on this computer.</div>}
        <div className="agentpanel">
          <b>Agent assistant</b>
          <select className="input" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            {db!.agents.map((a) => <option key={a.id} value={a.id}>{a.name} - {a.role}</option>)}</select>
          <div className="card col" style={{ padding: 12 }}>
            <b className="small"><Eye size={13} style={{ verticalAlign: -2 }} /> Study this page</b>
            <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Optional: what should they look for?" />
            <button className="btn blue" disabled={!!busy || !agent} onClick={study}>{busy === "study" ? `${agent?.name} is reading...` : "Study page"}</button>
          </div>
          <div className="card col" style={{ padding: 12 }}>
            <b className="small"><Wand2 size={13} style={{ verticalAlign: -2 }} /> Ask to operate</b>
            <span className="tiny muted">{access ? `Access granted until ${new Date(access.until).toLocaleTimeString()}` : "Needs access approval first"}. Every action plan is approved by you before it runs.</span>
            <textarea className="input" rows={3} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. Reply politely to the newest comment on our latest post" />
            <button className="btn primary" disabled={!!busy || !goal || !agent} onClick={operate}>{busy === "plan" ? "Planning..." : "Plan & send for approval"}</button>
          </div>
          {result && <div className="card small" style={{ padding: 12 }}><Rich text={result} /></div>}
        </div>
      </div>
    </div>
  );
}
