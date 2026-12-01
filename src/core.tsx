// App-wide state: the engine snapshot, live office states, activity and toasts.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import type { Activity, CoreEvent, DB, OfficeStatus } from "../core/types";

interface Toast { id: number; level: "info" | "error" | "success"; text: string }
interface Ctx {
  db: DB | null;
  office: Record<string, OfficeStatus>;
  activity: Activity[];
  toasts: Toast[];
  call: <T = any>(m: string, ...a: any[]) => Promise<T>;
  toast: (text: string, level?: Toast["level"]) => void;
  onExecute: (cb: (e: Extract<CoreEvent, { type: "execute-actions" }>) => void) => () => void;
}

const C = createContext<Ctx>(null as any);
export const useCore = () => useContext(C);

export function CoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const [office, setOffice] = useState<Record<string, OfficeStatus>>({});
  const [activity, setActivity] = useState<Activity[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const pending = useRef<any>(null);
  const execListeners = useRef(new Set<(e: any) => void>());

  const refresh = () => {
    if (pending.current) return;
    pending.current = setTimeout(async () => {
      pending.current = null;
      setDb(await api.call<DB>("snapshot"));
    }, 120);
  };

  const toast = (text: string, level: Toast["level"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, level, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  };

  useEffect(() => {
    (async () => {
      const snap = await api.call<DB>("snapshot");
      setDb(snap);
      setActivity(snap.activity.slice(-60).reverse());
      setOffice(await api.call("getOffice"));
    })();
    return api.on((e) => {
      if (e.type === "db") refresh();
      else if (e.type === "office") setOffice(e.office);
      else if (e.type === "activity") setActivity((a) => [e.activity, ...a].slice(0, 60));
      else if (e.type === "toast") toast(e.text, e.level);
      else if (e.type === "execute-actions") execListeners.current.forEach((l) => l(e));
    });
  }, []);

  useEffect(() => { if (db) document.documentElement.dataset.theme = db.settings.theme; }, [db?.settings.theme]);

  const value = useMemo<Ctx>(() => ({
    db, office, activity, toasts, toast,
    call: async (m, ...a) => {
      try { return await api.call(m, ...a); }
      catch (e: any) { toast(String(e?.message || e).replace(/^Error invoking remote method 'core': (Error: )?/, ""), "error"); throw e; }
    },
    onExecute: (cb) => { execListeners.current.add(cb); return () => execListeners.current.delete(cb); },
  }), [db, office, activity, toasts]);

  return <C.Provider value={value}>{children}</C.Provider>;
}
