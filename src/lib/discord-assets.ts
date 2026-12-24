import { spawn } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { DISCIPLINES } from "./catalog";
import { configDir } from "./config";
import { gameIconPng, gameIconsReady } from "./game-icons";
import { assetUrl, slugify, STYLE_LOGOS } from "./icons";
import { fitSquarePng } from "./png";

const SHORT_KEYS: Record<string, string> = {
  "discipline-technicien-du-bouclier": "discipline-bouclier-tech",
};

let uploaded = new Set<string>();
let exportJob: Promise<void> | null = null;
let exportDone = false;
let lastRefresh = 0;
let exportError: string | null = null;

export function discordAssetDir(): string {
  return path.join(configDir(), "discord-assets");
}

export function discordAssetNames(): string[] {
  return [
    "unknown",
    "idle",
    "dead",
    "tank",
    "heal",
    "dps",
    "empire",
    "republic",
    ...STYLE_LOGOS.map((style) => style.slug),
    ...DISCIPLINES.map((discipline) => `discipline-${slugify(discipline.name)}`),
  ];
}

export function discordAssetKey(name: string): string {
  return SHORT_KEYS[name] ?? name;
}

export function presenceImage(name: string): string {
  const key = discordAssetKey(name);
  if (uploaded.has(key)) return key;
  return assetUrl(name);
}

export function rememberUploadedAssets(names: string[]): void {
  uploaded = new Set(names.map((name) => name.toLowerCase()));
}

export async function refreshUploadedAssets(clientId: string | null): Promise<void> {
  if (!clientId) return;
  const now = Date.now();
  if (now - lastRefresh < 15000) return;
  lastRefresh = now;
  try {
    const response = await fetch(
      `https://discord.com/api/v10/oauth2/applications/${clientId}/assets?nocache=true`,
      { cache: "no-store", signal: AbortSignal.timeout(4000) },
    );
    if (!response.ok) return;
    const assets = (await response.json()) as Array<{ name?: string }>;
    if (!Array.isArray(assets)) return;
    rememberUploadedAssets(assets.map((asset) => asset.name ?? "").filter(Boolean));
  } catch {
    // Discord stays on the hosted Holocom emblems until the list can be read.
  }
}

async function exportDiscordAssets(): Promise<boolean> {
  exportError = null;
  if (!(await gameIconsReady())) {
    exportError = "SWTOR est introuvable, les logos du jeu ne peuvent pas être préparés.";
    return false;
  }
  const dir = discordAssetDir();
  await mkdir(dir, { recursive: true });
  let written = 0;
  for (const name of discordAssetNames()) {
    const png = await gameIconPng(name);
    if (!png) continue;
    const key = discordAssetKey(name);
    await writeFile(path.join(dir, `${key}.png`), fitSquarePng(png));
    written += 1;
  }
  if (!written) {
    exportError = "Aucun logo du jeu n'a pu être préparé pour Discord.";
    return false;
  }
  return written === discordAssetNames().length;
}

export function prepareDiscordAssets(): void {
  if (exportDone || exportJob) return;
  exportJob = exportDiscordAssets()
    .then((complete) => {
      exportDone = complete;
    })
    .catch((error: unknown) => {
      exportError = error instanceof Error ? error.message : "Préparation des logos Discord impossible";
    })
    .finally(() => {
      exportJob = null;
    });
}

export async function discordAssetStatus(): Promise<{
  folder: string;
  exported: number;
  total: number;
  uploaded: number;
  preparing: boolean;
  error: string | null;
}> {
  const names = discordAssetNames();
  const keys = new Set(names.map((name) => discordAssetKey(name)));
  let exported = 0;
  try {
    const files = await readdir(discordAssetDir());
    exported = files.filter((file) => keys.has(file.replace(/\.png$/i, ""))).length;
  } catch {
    exported = 0;
  }
  let uploadedCount = 0;
  for (const key of keys) if (uploaded.has(key)) uploadedCount += 1;
  return {
    folder: discordAssetDir(),
    exported,
    total: names.length,
    uploaded: uploadedCount,
    preparing: exportJob !== null,
    error: exportError,
  };
}

export async function openDiscordAssetDir(): Promise<string> {
  const dir = discordAssetDir();
  await mkdir(dir, { recursive: true });
  const command = process.platform === "win32" ? "explorer.exe" : "xdg-open";
  spawn(command, [dir], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  return dir;
}
