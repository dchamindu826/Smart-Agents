// Shared UI building blocks.
import { useEffect, useRef, type ReactNode } from "react";
import { X, Paperclip, FileText, Image as ImageIcon } from "lucide-react";
import type { Agent, Attachment } from "../core/types";
import { uid } from "../core/types";

export function Avatar({ src, name, color, size = 36 }: { src?: string; name: string; color?: string; size?: number }) {
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.4, background: src ? `center/cover url(${src})` : color || "#8f95ad" }}>
      {!src && (name || "?").slice(0, 1).toUpperCase()}
    </div>
  );
}

export const AgentAvatar = ({ a, size = 36 }: { a?: Agent; size?: number }) =>
  a?.avatar ? <Avatar src={a.avatar} name={a.name} size={size} /> : <BotFace color={a?.color ?? "#8f95ad"} size={size} />;

// Default agent picture: a bot head in the agent's colour (same family as the Smart Agents logo).
export function BotFace({ color, size }: { color: string; size: number }) {
  return (
    <div className="avatar" style={{ width: size, height: size, background: `radial-gradient(circle at 30% 25%, ${color}, ${color}cc 60%, ${color}99)` }}>
      <svg viewBox="0 0 40 40" width={size * 0.74} height={size * 0.74}>
        <line x1="20" y1="4" x2="20" y2="10" stroke="#0b0d14" strokeWidth="2.4" strokeLinecap="round" opacity=".55" />
        <circle cx="20" cy="4" r="2.6" fill="#fff" />
        <rect x="6" y="10" width="28" height="22" rx="9" fill="#0b0d14" opacity=".82" />
        <rect x="10" y="15" width="20" height="10" rx="5" fill="#fff" />
        <circle cx="16" cy="20" r="2.4" fill={color} /><circle cx="24" cy="20" r="2.4" fill={color} />
      </svg>
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { width: "min(1080px, 96vw)" } : undefined}>
        <header><h2>{title}</h2><button className="icon-btn right" onClick={onClose}><X size={16} /></button></header>
        <div className="body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <div className="field"><label>{label}</label>{children}{hint && <span className="tiny faint">{hint}</span>}</div>
);

const TEXT_EXT = /\.(txt|md|csv|json|js|jsx|ts|tsx|py|java|c|cpp|cs|go|rs|php|rb|html|css|scss|sql|yaml|yml|xml|sh|bat|ps1|ini|env|log|kt|swift|dart)$/i;

export async function readFiles(files: FileList | File[]): Promise<Attachment[]> {
  const out: Attachment[] = [];
  for (const f of Array.from(files)) {
    const base = { id: uid(), name: f.name, mime: f.type || "application/octet-stream", size: f.size };
    if (f.type.startsWith("text/") || TEXT_EXT.test(f.name) || f.type === "application/json") {
      out.push({ ...base, text: await f.text() });
    } else if (f.type.startsWith("image/")) {
      out.push({ ...base, dataUrl: await resizeImage(f, 1600) });
    } else if (/^(video|audio)\//.test(f.type) && (window as any).smartAgents?.pathForFile?.(f)) {
      out.push({ ...base, path: (window as any).smartAgents.pathForFile(f) }); // the engine studies it from disk
    } else if (f.size < 2_000_000) {
      out.push({ ...base, dataUrl: await fileToDataUrl(f) });
    } else out.push(base);
  }
  return out;
}

export const fileToDataUrl = (f: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(f); });

export async function resizeImage(f: Blob, max = 512): Promise<string> {
  const url = await fileToDataUrl(f);
  const img = new Image();
  await new Promise((r) => { img.onload = r; img.src = url; });
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(f.type === "image/png" ? "image/png" : "image/jpeg", 0.88);
}

export function ImagePicker({ value, onChange, size = 84, round = true, label = "Upload" }: { value?: string; onChange: (v: string) => void; size?: number; round?: boolean; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="row">
      <div onClick={() => ref.current?.click()} style={{ width: size, height: size, borderRadius: round ? "50%" : 18, cursor: "pointer",
        background: value ? `center/cover url(${value})` : "var(--panel-2)", border: "1.5px dashed var(--border-2)", display: "grid", placeItems: "center" }}>
        {!value && <ImageIcon size={22} className="muted" />}
      </div>
      <div className="col" style={{ gap: 6 }}>
        <button className="btn sm" type="button" onClick={() => ref.current?.click()}>{label}</button>
        {value && <button className="btn sm ghost danger" type="button" onClick={() => onChange("")}>Remove</button>}
      </div>
      <input ref={ref} type="file" accept="image/*" hidden onChange={async (e) => e.target.files?.[0] && onChange(await resizeImage(e.target.files[0], 512))} />
    </div>
  );
}

export function AttachmentEditor({ value, onChange }: { value: Attachment[]; onChange: (v: Attachment[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="col">
      <div className="dropzone" onClick={() => ref.current?.click()}
        onDragOver={(e) => e.preventDefault()} onDrop={async (e) => { e.preventDefault(); onChange([...value, ...(await readFiles(e.dataTransfer.files))]); }}>
        <Paperclip size={14} style={{ verticalAlign: -2 }} /> Drop files here or click - documents, code, images, reference videos (agents study videos before they start)
      </div>
      <input ref={ref} type="file" multiple hidden onChange={async (e) => { if (e.target.files) onChange([...value, ...(await readFiles(e.target.files))]); e.target.value = ""; }} />
      {!!value.length && <div className="row wrap">{value.map((a) => (
        <span key={a.id} className="att">{a.dataUrl?.startsWith("data:image") ? <ImageIcon size={13} /> : <FileText size={13} />}{a.name}
          <span className="faint">{fmtBytes(a.size)}</span>
          <button className="btn ghost sm" style={{ padding: 0 }} onClick={() => onChange(value.filter((x) => x.id !== a.id))}><X size={12} /></button></span>))}
      </div>}
    </div>
  );
}

export const fmtBytes = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
export const money = (n: number) => n === 0 ? "$0.00" : n >= 100 ? `$${n.toFixed(0)}` : n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(4)}`;
export const num = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n);
export function ago(ts: number) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`; return new Date(ts).toLocaleDateString();
}

export const PALETTE = ["#ff7a3d", "#4fd6ff", "#58ff6b", "#ffd166", "#c77dff", "#ff5c8a", "#2fd68a", "#7c8cff", "#ffb84d", "#00d1c1"];
