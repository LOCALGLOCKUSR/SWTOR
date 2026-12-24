import { open, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { discordClientId } from "./config";
import { detectLogDir, detectProcesses, findGamePath } from "./detect";
import { clearPresence, pushPresence } from "./discord";
import { prepareDiscordAssets, refreshUploadedAssets } from "./discord-assets";
import { applyLine, emptySession, type SessionState } from "./session";

type LiveStore = {
  state: SessionState;
  file: string | null;
  offset: number;
  pending: string;
  error: string | null;
  started: boolean;
  logDir: string | null;
  gamePath: string | null;
  gameRunning: boolean;
  sawGame: boolean;
  missingGameTicks: number;
  discordRunning: boolean;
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
      logDir: null,
      gamePath: null,
      gameRunning: false,
      sawGame: false,
      missingGameTicks: 0,
      discordRunning: false,
      discord: { connected: false, detail: "Discord non configuré" },
    };
  }
  return globalStore.__holocom;
}

export function liveEnabled(): boolean {
  return process.env.HOLOCOM_LIVE === "1" || process.env.HOLOCOM_AUTO === "1";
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

let ticking = false;

async function readNewBytes(file: string, offset: number, size: number): Promise<Buffer> {
  const handle = await open(/* turbopackIgnore: true */ file, "r");
  try {
    const length = Math.max(0, size - offset);
    const buffer = Buffer.alloc(length);
    if (length) await handle.read(buffer, 0, length, offset);
    return buffer;
  } finally {
    await handle.close();
  }
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await tickOnce();
  } catch (error) {
    store().error = error instanceof Error ? error.message : "Lecture impossible";
  } finally {
    ticking = false;
  }
}

async function tickOnce() {
  const current = store();
  const detected = await detectLogDir();
  const processes = await detectProcesses();
  current.logDir = detected.logDir;
  current.gamePath = await findGamePath();
  current.gameRunning = processes.gameRunning;
  current.discordRunning = processes.discordRunning;

  if (processes.gameRunning) {
    current.sawGame = true;
    current.missingGameTicks = 0;
  } else if (current.sawGame) {
    current.missingGameTicks += 1;
  }

  const clientId = await discordClientId();
  prepareDiscordAssets();
  await refreshUploadedAssets(clientId);

  if (process.platform === "win32" && !processes.gameRunning) {
    current.discord = await clearPresence(clientId);
    if (!current.sawGame) current.error = "En attente du lancement de SWTOR";
    if (current.sawGame && current.missingGameTicks >= 8) {
      process.exit(0);
    }
    if (!current.sawGame) return;
  }

  if (!detected.logDir) {
    current.error = "Aucun dossier de journal trouvé";
    return;
  }

  try {
    const file = await newestLog(detected.logDir);
    if (!file) {
      current.error = `Aucun journal dans ${detected.logDir}`;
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
    if (info.size !== current.offset) {
      const chunk = new TextDecoder("windows-1252").decode(await readNewBytes(file, current.offset, info.size));
      current.offset = info.size;
      const text = current.pending + chunk;
      const lines = text.split(/\r?\n/);
      current.pending = lines.pop() ?? "";
      for (const line of lines) applyLine(current.state, line);
    }
    current.error = null;
    if (process.platform !== "win32" || processes.gameRunning) {
      current.discord = await pushPresence(current.state, clientId);
    }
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
    logDir: current.logDir,
    gamePath: current.gamePath,
    gameRunning: current.gameRunning,
    discordRunning: current.discordRunning,
  };
}
