// Account: the director's own profile (agents read the description).
import { useState } from "react";
import { Save } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { Field, ImagePicker } from "../ui";

export default function AccountPage({ nav: _ }: { nav: Nav }) {
  const { db, call, toast } = useCore();
  const [u, setU] = useState({ ...db!.user });
  return (
    <div className="bento">
      <div className="card span-8 col">
        <h3>Your profile</h3>
        <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
          <ImagePicker value={u.avatar} onChange={(v) => setU({ ...u, avatar: v })} size={120} label="Profile photo" />
          <div className="col grow">
            <div className="row"><Field label="Name"><input className="input" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} /></Field>
              <Field label="Role"><input className="input" value={u.role} onChange={(e) => setU({ ...u, role: e.target.value })} /></Field></div>
            <Field label="About you" hint="Agents read this - how you like to work, decide and communicate.">
              <textarea className="input" rows={6} value={u.description} onChange={(e) => setU({ ...u, description: e.target.value })} /></Field>
            <button className="btn primary" style={{ width: "fit-content" }} onClick={async () => { await call("updateUser", u); toast("Profile saved", "success"); }}><Save size={15} />Save profile</button>
          </div>
        </div>
      </div>
      <div className="card span-4 col" style={{ alignItems: "center", textAlign: "center", justifyContent: "center" }}>
        <img src={db!.settings.theme === "dark" ? "./logo-dark.svg" : "./logo-light.svg"} alt="Smart Agents" style={{ width: "100%" }} />
        <div className="small muted">Version 1.0.0</div>
        <div className="row small muted">A product of <img src="./lumi-logo.png" alt="LUMI" style={{ height: 26, background: "#fff", borderRadius: 6, padding: 3 }} /></div>
      </div>
    </div>
  );
}
