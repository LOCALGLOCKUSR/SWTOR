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

export async function discordClientId(): Promise<string | null> {
  const fromEnv = process.env.DISCORD_CLIENT_ID?.trim();
  if (fromEnv) return fromEnv;
  const config = await readConfig();
  return config.discordClientId?.trim() || null;
}
