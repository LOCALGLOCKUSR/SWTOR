import { execFile } from "node:child_process";
import { access, readdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { readConfig } from "./config";

const execFileAsync = promisify(execFile);

export type DetectedPaths = {
  logDir: string | null;
  candidates: string[];
};

function homeDir(): string {
  return process.env.USERPROFILE || process.env.HOME || os.homedir();
}

let documentsCache: string | null | undefined;

async function knownDocuments(): Promise<string | null> {
  if (process.platform !== "win32") return null;
  if (documentsCache !== undefined) return documentsCache;
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-Command", "[Environment]::GetFolderPath('MyDocuments')"],
      { windowsHide: true, timeout: 8000 },
    );
    documentsCache = stdout.trim() || null;
  } catch {
    documentsCache = null;
  }
  return documentsCache;
}

export async function logDirCandidates(): Promise<string[]> {
  if (process.env.HOLOCOM_LOG_DIR) return [process.env.HOLOCOM_LOG_DIR];
  const saved = (await readConfig()).logDir?.trim();
  if (saved) return [saved];
  const home = homeDir();
  const documents = await knownDocuments();
  const oneDriveRoots = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial].filter(
    (dir): dir is string => Boolean(dir),
  );
  const candidates = [
    documents ? path.join(documents, "Star Wars - The Old Republic", "CombatLogs") : null,
    path.join(home, "Documents", "Star Wars - The Old Republic", "CombatLogs"),
    path.join(home, "OneDrive", "Documents", "Star Wars - The Old Republic", "CombatLogs"),
    path.join(home, "OneDrive", "Dokumente", "Star Wars - The Old Republic", "CombatLogs"),
    ...oneDriveRoots.flatMap((root) => [
      path.join(root, "Documents", "Star Wars - The Old Republic", "CombatLogs"),
      path.join(root, "Dokumente", "Star Wars - The Old Republic", "CombatLogs"),
    ]),
  ].filter((dir): dir is string => Boolean(dir));

  const steamRoots = [
    path.join(home, ".local", "share", "Steam", "steamapps", "compatdata", "1286830", "pfx", "drive_c", "users", "steamuser", "Documents", "Star Wars - The Old Republic", "CombatLogs"),
    path.join(home, ".steam", "steam", "steamapps", "compatdata", "1286830", "pfx", "drive_c", "users", "steamuser", "Documents", "Star Wars - The Old Republic", "CombatLogs"),
  ];
  return [...candidates, ...steamRoots];
}

async function dirHasLogs(dir: string): Promise<number | null> {
  try {
    const entries = await readdir(/* turbopackIgnore: true */ dir);
    const logs = entries.filter((name) => /^combat_.*\.txt$/i.test(name));
    if (!logs.length) return null;
    const times = await Promise.all(
      logs.map(async (name) => (await stat(/* turbopackIgnore: true */ path.join(dir, name))).mtimeMs),
    );
    return Math.max(...times);
  } catch {
    return null;
  }
}

export async function detectLogDir(): Promise<DetectedPaths> {
  const candidates = await logDirCandidates();
  let best: { dir: string; mtime: number } | null = null;
  for (const dir of candidates) {
    const mtime = await dirHasLogs(dir);
    if (mtime !== null && (!best || mtime > best.mtime)) best = { dir, mtime };
  }
  if (best) return { logDir: best.dir, candidates };
  for (const dir of candidates) {
    try {
      if ((await stat(/* turbopackIgnore: true */ dir)).isDirectory()) return { logDir: dir, candidates };
    } catch {
      // Try the next known folder.
    }
  }
  return { logDir: null, candidates };
}

async function windowsProcessList(): Promise<string> {
  const { stdout } = await execFileAsync("tasklist", ["/NH", "/FO", "CSV"], { windowsHide: true, timeout: 8000 });
  return stdout.toLowerCase();
}

async function processListed(image: string): Promise<boolean> {
  try {
    if (process.platform === "win32") {
      const processes = await windowsProcessList();
      return processes.includes(`"${image.toLowerCase()}"`);
    }
    const { stdout } = await execFileAsync("ps", ["-A", "-o", "comm="], { windowsHide: true });
    return stdout.toLowerCase().includes(image.replace(/\.exe$/i, "").toLowerCase());
  } catch {
    return false;
  }
}

export function steamLibraryPaths(vdf: string): string[] {
  return [...vdf.matchAll(/"path"\s+"([^"]+)"/g)].map((match) => match[1].replace(/\\\\/g, "\\"));
}

async function steamGameCandidates(): Promise<string[]> {
  if (process.platform !== "win32") return [];
  const roots = [
    "C:\\Program Files (x86)\\Steam\\steamapps\\libraryfolders.vdf",
    "C:\\Program Files\\Steam\\steamapps\\libraryfolders.vdf",
    "D:\\Steam\\steamapps\\libraryfolders.vdf",
    "D:\\SteamLibrary\\steamapps\\libraryfolders.vdf",
  ];
  const relative = path.join(
    "steamapps",
    "common",
    "Star Wars - The Old Republic",
    "swtor",
    "retailclient",
    "swtor.exe",
  );
  const found: string[] = [];
  for (const file of roots) {
    try {
      const vdf = await readFile(/* turbopackIgnore: true */ file, "utf8");
      for (const library of steamLibraryPaths(vdf)) found.push(path.join(library, relative));
    } catch {
      // Steam is not installed in this default folder.
    }
  }
  return found;
}

const GAME_CANDIDATES = [
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "C:\\Program Files\\Steam\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "C:\\Program Files (x86)\\Electronic Arts\\BioWare\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "C:\\Program Files\\Electronic Arts\\BioWare\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "D:\\SteamLibrary\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
];

async function exists(file: string): Promise<boolean> {
  try {
    await access(/* turbopackIgnore: true */ file);
    return true;
  } catch {
    return false;
  }
}

export async function findGamePath(): Promise<string | null> {
  const saved = (await readConfig()).gamePath?.trim();
  if (saved && (await exists(saved))) return saved;
  if (process.env.HOLOCOM_GAME_PATH && (await exists(process.env.HOLOCOM_GAME_PATH))) {
    return process.env.HOLOCOM_GAME_PATH;
  }
  for (const candidate of [...GAME_CANDIDATES, ...(await steamGameCandidates())]) {
    if (await exists(candidate)) return candidate;
  }
  return null;
}

export async function detectProcesses(): Promise<{ gameRunning: boolean; discordRunning: boolean }> {
  try {
    if (process.platform === "win32") {
      const processes = await windowsProcessList();
      return {
        gameRunning: processes.includes('"swtor.exe"'),
        discordRunning: ['"discord.exe"', '"discordptb.exe"', '"discordcanary.exe"'].some((name) => processes.includes(name)),
      };
    }
  } catch (error) {
    throw error instanceof Error ? error : new Error("Détection des processus impossible");
  }
  const discordRunning = await processListed("discord");
  return { gameRunning: await processListed("swtor.exe"), discordRunning };
}
