import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { applyLine, emptySession, type SessionState } from "./session";
import { pushPresence } from "./discord";

type LiveStore = {
  state: SessionState;
  file: string | null;
  offset: number;
  pending: string;
  error: string | null;
  started: boolean;
  discord: { connected: boolean; detail: string };
};

const globalStore = globalThis as typeof globalThis & { __holocom?: LiveStore };

function store(): LiveStore {
  if (!globalStore.__holocom) {
    globalStore.__holocom = {
      state: emptySession(),
      file: null,
      offset: 0,
      pending: "",
      error: null,
      started: false,
      discord: { connected: false, detail: "Discord non configuré" },
    };
  }
  return globalStore.__holocom;
}

export function liveEnabled(): boolean {
  return process.env.HOLOCOM_LIVE === "1";
}

export function defaultLogDir(): string {
  if (process.env.HOLOCOM_LOG_DIR) return process.env.HOLOCOM_LOG_DIR;
  const home = process.env.USERPROFILE || process.env.HOME || "";
  return path.join(home, "Documents", "Star Wars - The Old Republic", "CombatLogs");
}

async function newestLog(dir: string): Promise<string | null> {
  const entries = await readdir(/* turbopackIgnore: true */ dir);
  const logs = entries.filter((name) => /^combat_.*\.txt$/i.test(name));
  if (!logs.length) return null;
  const ranked = await Promise.all(
    logs.map(async (name) => {
      const full = path.join(dir, name);
      const info = await stat(/* turbopackIgnore: true */ full);
      return { full, mtime: info.mtimeMs };
    }),
  );
  ranked.sort((a, b) => b.mtime - a.mtime);
  return ranked[0]?.full ?? null;
}

async function tick() {
  const current = store();
  const dir = defaultLogDir();
  try {
    const file = await newestLog(dir);
    if (!file) {
      current.error = `Aucun journal dans ${dir}`;
      return;
    }
    if (file !== current.file) {
      current.file = file;
      current.offset = 0;
      current.pending = "";
      current.state = emptySession();
    }
    const info = await stat(/* turbopackIgnore: true */ file);
    if (info.size < current.offset) {
      current.offset = 0;
      current.pending = "";
      current.state = emptySession();
    }
    if (info.size === current.offset) {
      current.error = null;
      return;
    }
    const handle = await readFile(/* turbopackIgnore: true */ file);
    const chunk = new TextDecoder("windows-1252").decode(handle.subarray(current.offset));
    current.offset = info.size;
    const text = current.pending + chunk;
    const lines = text.split(/\r?\n/);
    current.pending = lines.pop() ?? "";
    for (const line of lines) applyLine(current.state, line);
    current.error = null;
    current.discord = await pushPresence(current.state);
  } catch (error) {
    current.error = error instanceof Error ? error.message : "Lecture du journal impossible";
  }
}

export function ensureLive() {
  const current = store();
  if (!liveEnabled() || current.started) return;
  current.started = true;
  void tick();
  setInterval(() => {
    void tick();
  }, 1000);
}

export function liveSnapshot() {
  const current = store();
  return {
    state: current.state,
    file: current.file,
    error: current.error,
    discord: current.discord,
    logDir: defaultLogDir(),
  };
}
