import { execFile } from "node:child_process";
import { access, readdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { readConfig, writeConfig } from "./config";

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

const LOG_NAME = /^combat_.*\.txt$/i;

/** SWTOR names logs combat_YYYY-MM-DD_HH_MM_SS_ffffff.txt, so the last name is the newest file. */
export async function newestLog(dir: string): Promise<string | null> {
  const logs = (await readdir(/* turbopackIgnore: true */ dir)).filter((name) => LOG_NAME.test(name)).sort();
  const last = logs.at(-1);
  return last ? path.join(dir, last) : null;
}

async function newestLogTime(dir: string): Promise<number | null> {
  try {
    const file = await newestLog(dir);
    return file ? (await stat(/* turbopackIgnore: true */ file)).mtimeMs : null;
  } catch {
    return null;
  }
}

const LOG_DIR_CACHE_MS = 15_000;
let logDirCheck: { at: number; value: DetectedPaths } | null = null;
let gameCheck: { at: number; value: string | null } | null = null;

export function forgetDetectedPaths(): void {
  logDirCheck = null;
  gameCheck = null;
}

export async function detectLogDir(): Promise<DetectedPaths> {
  if (logDirCheck && Date.now() - logDirCheck.at < LOG_DIR_CACHE_MS) return logDirCheck.value;
  const value = await scanLogDirs();
  logDirCheck = { at: Date.now(), value };
  return value;
}

async function scanLogDirs(): Promise<DetectedPaths> {
  const candidates = await logDirCandidates();
  let best: { dir: string; mtime: number } | null = null;
  for (const dir of candidates) {
    const mtime = await newestLogTime(dir);
    if (mtime !== null && (!best || mtime > best.mtime)) best = { dir, mtime };
  }
  if (best) return { logDir: best.dir, candidates };
  for (const dir of candidates) {
    if (await isDirectory(dir)) return { logDir: dir, candidates };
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

const GAME_FOLDERS = ["Star Wars - The Old Republic", "Star Wars-The Old Republic"];
const RETAIL_EXE = ["swtor", "retailclient", "swtor.exe"];

async function exists(file: string): Promise<boolean> {
  try {
    await access(/* turbopackIgnore: true */ file);
    return true;
  } catch {
    return false;
  }
}

export async function isDirectory(dir: string): Promise<boolean> {
  try {
    return (await stat(/* turbopackIgnore: true */ dir)).isDirectory();
  } catch {
    return false;
  }
}

/** Reads the values of one name from the output of `reg query`. */
export function registryValues(output: string, name: string): string[] {
  const values: string[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^\s+(.+?)\s+REG_(?:SZ|EXPAND_SZ)\s+(.+?)\s*$/);
    if (match && match[1].toLowerCase() === name.toLowerCase()) values.push(match[2]);
  }
  return values;
}

async function regQuery(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync("reg.exe", ["query", ...args], {
      windowsHide: true,
      timeout: 8000,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  } catch {
    return ""; // The key does not exist on this PC.
  }
}

async function steamRoots(): Promise<string[]> {
  const [user, machine] = await Promise.all([
    regQuery(["HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"]),
    regQuery(["HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam", "/v", "InstallPath"]),
  ]);
  return [
    ...registryValues(user, "SteamPath"),
    ...registryValues(machine, "InstallPath"),
    "C:\\Program Files (x86)\\Steam",
    "C:\\Program Files\\Steam",
  ];
}

async function uninstallFolders(): Promise<string[]> {
  const base = "Microsoft\\Windows\\CurrentVersion\\Uninstall";
  const outputs = await Promise.all(
    [`HKLM\\SOFTWARE\\WOW6432Node\\${base}`, `HKLM\\SOFTWARE\\${base}`, `HKCU\\SOFTWARE\\${base}`].map((key) =>
      regQuery([key, "/s", "/v", "InstallLocation"]),
    ),
  );
  return outputs
    .flatMap((output) => registryValues(output, "InstallLocation"))
    .map((folder) => folder.replace(/^"|"$/g, ""))
    .filter((folder) => /old republic|swtor/i.test(folder));
}

async function runningGamePath(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-Command", "(Get-Process swtor -ErrorAction SilentlyContinue | Select-Object -First 1).Path"],
      { windowsHide: true, timeout: 8000 },
    );
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

/** Accepts swtor.exe, launcher.exe, or any folder of the install, and returns swtor.exe. */
export async function resolveGamePath(input: string): Promise<string | null> {
  const value = input.trim().replace(/^"|"$/g, "");
  if (!value) return null;
  if (/swtor\.exe$/i.test(value)) return (await exists(value)) ? value : null;
  const folder = /\.exe$/i.test(value) ? path.dirname(value) : value;
  for (const tail of [RETAIL_EXE, RETAIL_EXE.slice(1), RETAIL_EXE.slice(2)]) {
    const candidate = path.join(folder, ...tail);
    if (await exists(candidate)) return candidate;
  }
  return null;
}

async function gameFolders(): Promise<string[]> {
  const libraries: string[] = [];
  for (const root of await steamRoots()) {
    libraries.push(root);
    try {
      const vdf = await readFile(/* turbopackIgnore: true */ path.join(root, "steamapps", "libraryfolders.vdf"), "utf8");
      libraries.push(...steamLibraryPaths(vdf));
    } catch {
      // Steam is not installed in this folder.
    }
  }
  const drives = [..."CDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => `${letter}:\\`);
  for (const drive of drives) {
    libraries.push(...["SteamLibrary", "Steam", "Games\\Steam", "Games\\SteamLibrary"].map((dir) => path.join(/* turbopackIgnore: true */ drive, dir)));
  }
  const parents = [
    ...libraries.map((library) => path.join(library, "steamapps", "common")),
    ...drives.flatMap((drive) =>
      ["Program Files (x86)\\Electronic Arts\\BioWare", "Program Files\\Electronic Arts\\BioWare", "Games", ""].map((dir) =>
        path.join(/* turbopackIgnore: true */ drive, dir),
      ),
    ),
  ];
  const folders = [
    ...(await uninstallFolders()),
    ...parents.flatMap((parent) => GAME_FOLDERS.map((name) => path.join(/* turbopackIgnore: true */ parent, name))),
  ];
  return [...new Set(folders)];
}

const GAME_RETRY_MS = 60_000;

export async function findGamePath(gameRunning = false): Promise<string | null> {
  const config = await readConfig();
  for (const chosen of [config.gamePath, process.env.HOLOCOM_GAME_PATH]) {
    const resolved = chosen ? await resolveGamePath(chosen) : null;
    if (resolved) return resolved;
  }
  if (process.platform !== "win32") return null;
  if (gameCheck?.value && (await exists(gameCheck.value))) return gameCheck.value;
  if (gameCheck && !gameCheck.value && Date.now() - gameCheck.at < GAME_RETRY_MS) return null;

  let value: string | null = null;
  for (const folder of await gameFolders()) {
    value = await resolveGamePath(folder);
    if (value) break;
  }
  if (!value && gameRunning) {
    value = await runningGamePath();
    // Only found because the game is open: keep it for the next launch.
    if (value) await writeConfig({ ...config, gamePath: value });
  }
  gameCheck = { at: Date.now(), value };
  return value;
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
    throw error instanceof Error ? error : new Error("Process detection failed");
  }
  const discordRunning = await processListed("discord");
  return { gameRunning: await processListed("swtor.exe"), discordRunning };
}
