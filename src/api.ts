// One API for the UI: the Electron bridge on desktop, or an in-page engine for the web preview.
import type { CoreEvent } from "../core/types";

type Bridge = { call: (m: string, ...a: any[]) => Promise<any>; on: (cb: (e: CoreEvent) => void) => () => void; desktop?: boolean };

let bridge: Bridge;
const w = window as any;

if (w.smartAgents) {
  bridge = w.smartAgents;
} else {
  // Web preview: run the same engine inside the page, saved to localStorage.
  const listeners = new Set<(e: CoreEvent) => void>();
  let engine: any;
  const ready = (async () => {
    const [{ Engine }, { Store }] = await Promise.all([import("../core/engine"), import("../core/store")]);
    const store = new Store({ read: () => localStorage.getItem("smart-agents-db"), write: (d) => localStorage.setItem("smart-agents-db", d) });
    engine = new Engine(store, (e) => listeners.forEach((l) => l(e)));
  })();
  bridge = {
    call: async (m, ...a) => { await ready; return structuredCloneSafe(await engine[m](...a)); },
    on: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    desktop: false,
  };
}

function structuredCloneSafe<T>(v: T): T { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

export const api = {
  call: <T = any>(method: string, ...args: any[]): Promise<T> => bridge.call(method, ...args),
  on: (cb: (e: CoreEvent) => void) => bridge.on(cb),
  desktop: !!w.smartAgents,
  /** Studio / Meeting live windows (desktop: real windows; web preview: same tab). */
  openWindow: (kind: "studio" | "meeting", id: string) => w.smartAgents?.openWindow ? w.smartAgents.openWindow(kind, id) : window.open(`#/${kind}/${id}`, "_blank"),
  saveRecording: (bytes: Uint8Array, name: string): Promise<string> => w.smartAgents?.saveRecording(bytes, name),
  showFile: (p: string) => w.smartAgents?.showFile(p),
  openFile: (p: string) => w.smartAgents?.openFile(p),
};

/** URL for a file in the studio workspace (renders, videos, downloads). */
export function fileUrl(p?: string) {
  if (!p) return "";
  const norm = p.replace(/\\/g, "/");
  const i = norm.indexOf("/workspace/");
  return i >= 0 ? `sa-file://w/${norm.slice(i + 11)}` : norm;
}
