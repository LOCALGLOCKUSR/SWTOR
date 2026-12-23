import { execFile } from "node:child_process";
import { access, readdir, stat } from "node:fs/promises";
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

export async function logDirCandidates(): Promise<string[]> {
  if (process.env.HOLOCOM_LOG_DIR) return [process.env.HOLOCOM_LOG_DIR];
  const saved = (await readConfig()).logDir?.trim();
  if (saved) return [saved];
  const home = homeDir();
  const candidates = [
    path.join(home, "Documents", "Star Wars - The Old Republic", "CombatLogs"),
    path.join(home, "OneDrive", "Documents", "Star Wars - The Old Republic", "CombatLogs"),
    path.join(home, "OneDrive", "Dokumente", "Star Wars - The Old Republic", "CombatLogs"),
  ];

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
  return { logDir: best?.dir ?? candidates[0] ?? null, candidates };
}

async function processListed(image: string): Promise<boolean> {
  try {
    if (process.platform === "win32") {
      const { stdout } = await execFileAsync("tasklist", ["/FI", `IMAGENAME eq ${image}`, "/NH"]);
      return stdout.toLowerCase().includes(image.toLowerCase());
    }
    const { stdout } = await execFileAsync("ps", ["-A", "-o", "comm="]);
    return stdout.toLowerCase().includes(image.replace(/\.exe$/i, "").toLowerCase());
  } catch {
    return false;
  }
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
  for (const candidate of GAME_CANDIDATES) {
    if (await exists(candidate)) return candidate;
  }
  return null;
}

export async function detectProcesses(): Promise<{ gameRunning: boolean; discordRunning: boolean }> {
  const [gameRunning, discordRunning] = await Promise.all([
    processListed("swtor.exe"),
    processListed(process.platform === "win32" ? "Discord.exe" : "discord"),
  ]);
  return { gameRunning, discordRunning };
}
