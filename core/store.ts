// Persistence. The engine only needs load/save; Electron uses a JSON file, the web preview uses localStorage.
import type { DB } from "./types";
import { seedDB, BUILTIN_SKILLS } from "./seed";

export interface StorageBackend {
  read(): string | null;
  write(data: string): void;
}

export class Store {
  db: DB;
  private timer: any = null;
  constructor(private backend: StorageBackend) {
    const raw = backend.read();
    this.db = raw ? migrate(JSON.parse(raw)) : seedDB();
    if (!raw) this.flush();
  }
  save() { // debounced
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }
  flush() {
    // keep the file bounded: usage and activity are trimmed to recent history
    if (this.db.usage.length > 50000) this.db.usage = this.db.usage.slice(-50000);
    if (this.db.activity.length > 300) this.db.activity = this.db.activity.slice(-300);
    this.backend.write(JSON.stringify(this.db));
  }
}

function migrate(db: DB): DB {
  const fresh = seedDB();
  for (const k of Object.keys(fresh) as (keyof DB)[]) if ((db as any)[k] === undefined) (db as any)[k] = fresh[k];
  db.settings = { ...fresh.settings, ...db.settings };
  // add any new built-in skills shipped with an update, without touching user edits
  for (const s of BUILTIN_SKILLS) if (!db.skills.find((x) => x.id === s.id)) db.skills.push(s);
  for (const c of db.conversations) if (c.status !== "idle") c.status = "idle"; // nothing is running after a restart
  return db;
}
