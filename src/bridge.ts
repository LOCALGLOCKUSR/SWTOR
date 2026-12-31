import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen as listenTauri } from "@tauri-apps/api/event";

export type Role = "tank" | "heal" | "dps";
export type Fight = { startedAt: string | null; damage: number; healing: number; taken: number; hits: number; crits: number; biggestHit: number };
export type Session = {
  characterName: string | null; server: string | null; area: string | null; difficulty: string | null; role: Role | null;
  faction: "empire" | "republic" | null; origin: string | null; companion: string | null; inCombat: boolean; dead: boolean;
  health: number | null; maxHealth: number | null; target: string | null; fight: Fight; deaths: number; linesRead: number;
};
export type Snapshot = {
  state: Session; error: string | null; logDir: string | null; gamePath: string | null; gameRunning: boolean; discordRunning: boolean; version: string;
  discord: { connected: boolean; detail: string };
  activity: { details: string; state: string; largeText: string; smallText: string; largeIcon: string; smallIcon: string };
  dps: number; hps: number; fightSeconds: number; styleLabel: string | null; disciplineLabel: string | null;
};
export type Config = {
  gamePath?: string | null; logDir?: string | null; language?: string | null; sayShortcut: string; closeWithGame: boolean; discord: boolean; loginSubmit: boolean; ready: boolean;
};
export type Entry = Omit<Fight, "startedAt"> & { ended: number; seconds: number; character: string | null; discipline: string | null; role: Role | null; area: string | null };
export type Status = {
  serverError: string | null; shortcutError: string | null; overlayUrl: string;
  update: { state: "disabled" | "idle" | "checking" | "upToDate" | "downloading" | "ready" | "failed"; version: string | null; percent: number; error: string | null };
};

type Demo = typeof import("./demo");
// The sample data exists only in `npm run dev`, to work on the interface in a browser.
const demo: Promise<Demo> | null = import.meta.env.DEV && !isTauri() ? import("./demo") : null;

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  return demo ? ((await demo).call(command, args) as T) : invoke<T>(command, args);
}
export function listen<T>(event: string, handler: (payload: T) => void): () => void {
  if (demo) {
    if (event !== "state") return () => {};
    const timer = setInterval(async () => handler((await (await demo).call("snapshot")) as T), 500);
    return () => clearInterval(timer);
  }
  const stop = listenTauri<T>(event, ({ payload }) => handler(payload));
  return () => void stop.then((end) => end());
}

export const api = {
  snapshot: () => call<Snapshot>("snapshot"),
  status: () => call<Status>("status"),
  config: () => call<Config>("get_config"),
  setConfig: (config: Config) => call<Config>("set_config", { config }),
  fights: () => call<Entry[]>("fights"),
  clearFights: () => call<void>("clear_fights"),
  launch: () => call<void>("launch"),
  pickFolder: () => call<string | null>("pick_folder"),
  say: (text: string) => call<boolean>("say", { text }),
  closeSay: () => call<void>("close_say"),
  mini: (on: boolean) => call<void>("mini", { on }),
  project: () => call<void>("open_project"),
  checkUpdate: () => call<void>("check_update"),
  diagnostics: () => call<string>("diagnostics"),
  hasPassword: () => call<boolean>("has_password"),
  savePassword: (password: string) => call<void>("save_password", { password }),
  forgetPassword: () => call<void>("forget_password"),
  quit: () => call<void>("quit_app"),
  trayTexts: (texts: string[]) => call<void>("tray_texts", { texts }),
};

const icons = new Map<string, Promise<string>>();
/** Icon from the player's own game, or the Holocom emblem when the game does not have it. */
export function iconUrl(name: string, gamePath: string | null): Promise<string> {
  const key = `${gamePath}|${name}`;
  let url = icons.get(key);
  if (!url) {
    url = call<ArrayBuffer>("icon", { name })
      .then((bytes) => URL.createObjectURL(new Blob([bytes], { type: "image/png" })))
      .catch(() => `/icons/${name}.png`);
    icons.set(key, url);
  }
  return url;
}
