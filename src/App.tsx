import { useEffect, useState } from "react";
import {
  Building2, Bot, BarChart3, ClipboardCheck, Globe, Home, KeyRound, MessagesSquare, Moon, Palette, Sparkles, Sun, UserCircle2, UsersRound,
} from "lucide-react";
import StudioPage from "./pages/Studio";
import StudioWindow from "./windows/StudioWindow";
import MeetingWindow from "./windows/MeetingWindow";
import { useCore } from "./core";
import { api } from "./api";
import { Avatar, Modal, Field, ImagePicker } from "./ui";
import HomePage from "./pages/Home";
import ChatPage from "./pages/Chat";
import StaffPage from "./pages/Staff";
import TeamsPage from "./pages/Teams";
import SkillsPage from "./pages/Skills";
import BusinessPage from "./pages/Business";
import BrowserPage from "./pages/Browser";
import ApprovalsPage from "./pages/Approvals";
import UsagePage from "./pages/Usage";
import SetupPage from "./pages/Setup";
import AccountPage from "./pages/Account";

export type Page = "home" | "chat" | "studio" | "approvals" | "browser" | "staff" | "teams" | "skills" | "business" | "usage" | "setup" | "account";
export interface Nav { go: (p: Page, arg?: any) => void; arg?: any }

const NAV: { group: string; items: { id: Page; label: string; icon: any; sub: string }[] }[] = [
  { group: "WORKSPACE", items: [
    { id: "home", label: "Office", icon: Home, sub: "Your AI workforce, live" },
    { id: "chat", label: "Chat", icon: MessagesSquare, sub: "Talk to agents and teams" },
    { id: "studio", label: "Studio", icon: Palette, sub: "Everything your agents designed and edited" },
    { id: "approvals", label: "Approval Desk", icon: ClipboardCheck, sub: "Review, correct, approve and publish" },
    { id: "browser", label: "Browser", icon: Globe, sub: "Your pages - agents study and operate with permission" },
  ] },
  { group: "COMPANY", items: [
    { id: "staff", label: "Staff", icon: Bot, sub: "Hire and train AI agents" },
    { id: "teams", label: "Teams", icon: UsersRound, sub: "Group agents into teams" },
    { id: "skills", label: "Skills", icon: Sparkles, sub: "Knowledge, methods, files and code" },
    { id: "business", label: "Business", icon: Building2, sub: "Everything agents should know about you" },
  ] },
  { group: "SYSTEM", items: [
    { id: "usage", label: "Usage & Cost", icon: BarChart3, sub: "Tokens and spend by model, agent and day" },
    { id: "setup", label: "Setup", icon: KeyRound, sub: "AI providers, models and pricing" },
    { id: "account", label: "Account", icon: UserCircle2, sub: "Your profile" },
  ] },
];

export default function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const h = () => setHash(location.hash); window.addEventListener("hashchange", h); return () => window.removeEventListener("hashchange", h); }, []);
  const m = /^#\/(studio|meeting)\/(.+)$/.exec(hash);
  if (m) return <PopupShell>{m[1] === "studio" ? <StudioWindow jobId={m[2]} /> : <MeetingWindow convId={m[2]} />}</PopupShell>;
  return <MainApp />;
}

function PopupShell({ children }: { children: any }) {
  const { db, toasts } = useCore();
  if (!db) return null;
  return <>{children}<div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.level}`}>{t.text}</div>)}</div></>;
}

function MainApp() {
  const { db, call, toasts } = useCore();
  const [page, setPage] = useState<Page>("home");
  const [arg, setArg] = useState<any>();
  const [splash, setSplash] = useState(!api.desktop && !sessionStorage.getItem("sa-splash"));
  useEffect(() => { if (splash) { const t = setTimeout(() => { setSplash(false); sessionStorage.setItem("sa-splash", "1"); }, 2800); return () => clearTimeout(t); } }, []);

  if (!db) return <div style={{ display: "grid", placeItems: "center", height: "100%" }} className="muted">Loading...</div>;
  const nav: Nav = { go: (p, a) => { setPage(p); setArg(a); }, arg };
  const current = NAV.flatMap((g) => g.items).find((i) => i.id === page)!;
  const pending = db.approvals.filter((a) => a.status === "pending").length;
  const running = db.conversations.filter((c) => c.status === "running").length;
  const flush = page === "chat" || page === "browser";

  return (
    <>
      <div className="shell">
        <aside className="side">
          <div className="brand"><img src="./mark.svg" alt="" /><div><b>SMART AGENTS</b><small>AI WORKFORCE</small></div></div>
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="nav-label">{g.group}</div>
              {g.items.map((i) => (
                <button key={i.id} className={`nav ${page === i.id ? "on" : ""}`} onClick={() => nav.go(i.id)}>
                  <span className="ic"><i.icon size={16} /></span>{i.label}
                  {i.id === "approvals" && pending > 0 && <span className="count">{pending}</span>}
                  {i.id === "chat" && running > 0 && <span className="count">{running}</span>}
                </button>
              ))}
            </div>
          ))}
          <div className="foot">POWERED BY <img src="./lumi-logo.png" alt="LUMI" /></div>
        </aside>
        <div className="main">
          <div className="top">
            <div><h1>{current.label}</h1><div className="sub">{current.sub}</div></div>
            <div className="grow" />
            <button className="icon-btn" title="Toggle theme" onClick={() => call("updateSettings", { theme: db.settings.theme === "dark" ? "light" : "dark" })}>
              {db.settings.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button className="row btn ghost" onClick={() => nav.go("account")}>
              <Avatar src={db.user.avatar} name={db.user.name} color="#7c8cff" size={30} />
              <div style={{ textAlign: "left", lineHeight: 1.2 }}><b style={{ fontSize: 13 }}>{db.user.name}</b><div className="tiny muted">{db.user.role}</div></div>
            </button>
          </div>
          <div className={`content ${flush ? "flush" : ""}`}>
            {page === "home" && <HomePage nav={nav} />}
            {page === "chat" && <ChatPage nav={nav} />}
            {page === "studio" && <StudioPage nav={nav} />}
            {page === "approvals" && <ApprovalsPage nav={nav} />}
            {page === "browser" && <BrowserPage nav={nav} />}
            {page === "staff" && <StaffPage nav={nav} />}
            {page === "teams" && <TeamsPage nav={nav} />}
            {page === "skills" && <SkillsPage nav={nav} />}
            {page === "business" && <BusinessPage nav={nav} />}
            {page === "usage" && <UsagePage nav={nav} />}
            {page === "setup" && <SetupPage nav={nav} />}
            {page === "account" && <AccountPage nav={nav} />}
          </div>
        </div>
      </div>
      {!db.settings.onboarded && !splash && <Welcome onDone={(p) => p && nav.go(p)} />}
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.level}`}>{t.text}</div>)}</div>
      {splash && <iframe src="./splash.html" title="splash" style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0, zIndex: 100,
        background: "var(--bg)" }} />}
    </>
  );
}

function Welcome({ onDone }: { onDone: (p?: Page) => void }) {
  const { db, call } = useCore();
  const [u, setU] = useState({ ...db!.user });
  const finish = async (p?: Page) => { await call("updateUser", u); await call("updateSettings", { onboarded: true }); onDone(p); };
  return (
    <Modal title={<span>Welcome to <span className="gradtext">Smart Agents</span></span>} onClose={() => finish()}
      footer={<><button className="btn" onClick={() => finish("home")}>Explore with the demo team</button>
        <button className="btn primary" onClick={() => finish("setup")}>Next: connect AI providers</button></>}>
      <div className="hero"><h2>Your AI workforce is ready.</h2><p>Create your account, connect Gemini, ChatGPT or Claude, then hire agents and build teams.</p>
        <img src="./mark.svg" alt="" /></div>
      <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
        <ImagePicker value={u.avatar} onChange={(v) => setU({ ...u, avatar: v })} label="Profile photo" />
        <div className="col grow">
          <Field label="Your name"><input className="input" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} /></Field>
          <Field label="Your role"><input className="input" value={u.role} onChange={(e) => setU({ ...u, role: e.target.value })} placeholder="Founder, Director, Manager..." /></Field>
          <Field label="About you (agents read this)"><textarea className="input" value={u.description} onChange={(e) => setU({ ...u, description: e.target.value })} /></Field>
        </div>
      </div>
      <p className="small muted">A demo team (offline, no API key) is included so you can see how everything works. Switch each agent to a real model in Staff after you add your keys.</p>
    </Modal>
  );
}
