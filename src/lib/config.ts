import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type HolocomConfig = {
  discordClientId?: string;
  gamePath?: string;
  logDir?: string;
};

export function configDir(): string {
  if (process.platform === "win32") {
    return path.join(process.env.LOCALAPPDATA || os.homedir(), "Holocom");
  }
  return path.join(os.homedir(), ".config", "holocom");
}

export function configPath(): string {
  return path.join(configDir(), "config.json");
}

export async function readConfig(): Promise<HolocomConfig> {
  try {
    const raw = await readFile(/* turbopackIgnore: true */ configPath(), "utf8");
    const parsed = JSON.parse(raw) as HolocomConfig;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function writeConfig(next: HolocomConfig): Promise<void> {
  await mkdir(/* turbopackIgnore: true */ configDir(), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ configPath(), `${JSON.stringify(next, null, 2)}\n`, "utf8");
}

const APP_ID = /^\d{17,20}$/;
export const SHARED_DISCORD_APP_ID = "1584669114008604714";

async function sharedDiscordAppId(): Promise<string | null> {
  const fromEnv = process.env.HOLOCOM_DISCORD_APP_ID?.trim();
  if (fromEnv && APP_ID.test(fromEnv)) return fromEnv;
  if (APP_ID.test(SHARED_DISCORD_APP_ID)) return SHARED_DISCORD_APP_ID;
  for (const file of [
    path.join(configDir(), "discord-app-id.txt"),
    path.join(process.cwd(), "discord-app-id.txt"),
    path.join(process.cwd(), "..", "discord-app-id.txt"),
  ]) {
    try {
      const value = (await readFile(/* turbopackIgnore: true */ file, "utf8")).trim();
      if (APP_ID.test(value)) return value;
    } catch {
      // The shared id is optional until the Holocom Discord application is published.
    }
  }
  return null;
}

export async function discordClientId(): Promise<string | null> {
  const fromEnv = process.env.DISCORD_CLIENT_ID?.trim();
  if (fromEnv) return fromEnv;
  const shared = await sharedDiscordAppId();
  if (shared) return shared;
  const config = await readConfig();
  const saved = config.discordClientId?.trim();
  return saved && APP_ID.test(saved) ? saved : null;
}

export async function discordAppIsShared(): Promise<boolean> {
  return (await sharedDiscordAppId()) !== null;
}
