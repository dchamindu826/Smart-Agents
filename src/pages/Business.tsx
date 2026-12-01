// Business: everything the agents should know - profile, contacts and custom knowledge sections.
import { useEffect, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { useCore } from "../core";
import type { Nav } from "../App";
import { AttachmentEditor, Field, ImagePicker } from "../ui";
import { uid, type Business } from "../../core/types";

const SUGGESTED = ["Marketing", "Social Media", "Development", "Project Planning", "Products & Pricing", "Customer Support", "Brand Guidelines", "Policies", "HR"];

export default function BusinessPage({ nav: _ }: { nav: Nav }) {
  const { db, call, toast } = useCore();
  const [b, setB] = useState<Business>(JSON.parse(JSON.stringify(db!.business)));
  const [cat, setCat] = useState<string>("All");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setB(JSON.parse(JSON.stringify(db!.business))); }, [db!.business]);
  const set = (p: Partial<Business>) => { setB({ ...b, ...p }); setDirty(true); };
  const save = async () => { await call("updateBusiness", b); setDirty(false); toast("Business details saved - every agent now knows this.", "success"); };
  const cats = ["All", ...new Set(b.sections.map((s) => s.category))];
  const sections = b.sections.filter((s) => cat === "All" || s.category === cat);
  const addSection = (category: string) => { set({ sections: [...b.sections, { id: uid(), category, title: "", content: "", attachments: [] }] }); setCat(category); };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row"><span className="muted">Agents read all of this before every task.</span>
        <button className="btn primary right" disabled={!dirty} onClick={save}><Save size={15} />{dirty ? "Save changes" : "Saved"}</button></div>
      <div className="bento">
        <div className="card span-7 col">
          <h3>Business profile</h3>
          <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
            <ImagePicker value={b.logo} onChange={(v) => set({ logo: v })} round={false} size={96} label="Upload logo" />
            <div className="col grow">
              <Field label="Business name"><input className="input" value={b.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="Tagline"><input className="input" value={b.tagline} onChange={(e) => set({ tagline: e.target.value })} /></Field>
            </div>
          </div>
          <Field label="What the business does"><textarea className="input" rows={5} value={b.description} onChange={(e) => set({ description: e.target.value })}
            placeholder="Products and services, customers, locations, what makes you different..." /></Field>
          <Field label="Address"><input className="input" value={b.address} onChange={(e) => set({ address: e.target.value })} /></Field>
        </div>
        <div className="card span-5 col">
          <h3>Contacts and links</h3>
          <ListField label="Phone numbers" values={b.phones} onChange={(v) => set({ phones: v })} placeholder="+94 7X XXX XXXX" />
          <ListField label="Emails" values={b.emails} onChange={(v) => set({ emails: v })} placeholder="hello@company.lk" />
          <ListField label="Websites and pages" values={b.websites} onChange={(v) => set({ websites: v })} placeholder="https://..." />
        </div>
      </div>

      <div className="card col">
        <div className="row wrap"><h3 style={{ margin: 0 }}>Knowledge sections</h3>
          <div className="tabs">{cats.map((c) => <button key={c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>{c}</button>)}</div></div>
        <div className="row wrap" style={{ gap: 6 }}><span className="small muted">Add section:</span>
          {SUGGESTED.map((s) => <button key={s} className="chip" style={{ cursor: "pointer" }} onClick={() => addSection(s)}><Plus size={11} />{s}</button>)}
          <button className="chip" style={{ cursor: "pointer" }} onClick={() => { const c = prompt("Category name"); if (c) addSection(c); }}><Plus size={11} />Custom...</button></div>
        {sections.map((s) => {
          const upd = (p: any) => set({ sections: b.sections.map((x) => x.id === s.id ? { ...x, ...p } : x) });
          return (
            <div key={s.id} className="card" style={{ background: "var(--panel-2)" }}>
              <div className="row"><span className="pill brand">{s.category}</span>
                <input className="input grow" value={s.title} placeholder="Section title, e.g. How we market on TikTok" onChange={(e) => upd({ title: e.target.value })} />
                <button className="btn ghost danger sm" onClick={() => set({ sections: b.sections.filter((x) => x.id !== s.id) })}><Trash2 size={14} /></button></div>
              <textarea className="input" rows={5} style={{ marginTop: 10 }} value={s.content} onChange={(e) => upd({ content: e.target.value })}
                placeholder="Write everything the team should know: process, rules, examples, targets..." />
              <div style={{ marginTop: 10 }}><AttachmentEditor value={s.attachments} onChange={(v) => upd({ attachments: v })} /></div>
            </div>);
        })}
        {!sections.length && <div className="empty small">No sections in this category yet.</div>}
      </div>
    </div>
  );
}

function ListField({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [v, setV] = useState("");
  const add = () => { if (v.trim()) { onChange([...values, v.trim()]); setV(""); } };
  return (
    <Field label={label}>
      <div className="row"><input className="input" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button className="btn" onClick={add}><Plus size={14} /></button></div>
      <div className="row wrap" style={{ gap: 6 }}>{values.map((x, i) => <span key={i} className="chip">{x}<button onClick={() => onChange(values.filter((_, j) => j !== i))}><X size={11} /></button></span>)}</div>
    </Field>
  );
}
