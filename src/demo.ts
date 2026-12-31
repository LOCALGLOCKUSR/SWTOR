import type { Config, Entry, Snapshot, Status } from "./bridge";

const params = new URLSearchParams(location.search);
const empty = params.has("empty");
let config: Config = { sayShortcut: "Ctrl+Shift+Enter", closeWithGame: true, discord: true, loginSubmit: false, ready: !params.has("first"), language: params.get("lang") };
let password = false;
const begin = Date.now();

function snapshot(): Snapshot {
  const seconds = 42 + (Date.now() - begin) / 1000;
  const dps = Math.round(18400 + Math.sin(seconds / 3) * 2600 + Math.sin(seconds * 1.7) * 700);
  const damage = Math.round(dps * seconds);
  return {
    version: "1.0.0", error: empty ? "noLogFolder" : null, gameRunning: !empty, discordRunning: !empty,
    logDir: empty ? null : "C:\\Users\\player\\Documents\\Star Wars - The Old Republic\\CombatLogs",
    gamePath: empty ? null : "D:\\SteamLibrary\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
    discord: { connected: !empty, detail: empty ? "waiting" : "sent" },
    dps: empty ? 0 : dps, hps: empty ? 0 : 1240, fightSeconds: empty ? 0 : seconds,
    styleLabel: empty ? null : "Sorcerer", disciplineLabel: empty ? null : "Madness",
    activity: {
      details: empty ? "Waiting for a character" : `${dps.toLocaleString("en-US")} DPS · ${damage.toLocaleString("en-US")} damage`,
      state: empty ? "Unknown area" : "In combat · Imperial Guard · Dromund Kaas", largeText: "", smallText: "",
      largeIcon: empty ? "unknown" : "discipline-folie", smallIcon: empty ? "idle" : "empire",
    },
    state: {
      characterName: empty ? null : "Kaelen Voss", server: empty ? null : "Darth Malgus", area: empty ? null : "Dromund Kaas", difficulty: null, role: empty ? null : "dps",
      faction: empty ? null : "empire", origin: empty ? null : "Sith Inquisitor", companion: empty ? null : "Khem Val", inCombat: !empty, dead: false,
      health: empty ? null : 301200, maxHealth: empty ? null : 312400, target: empty ? null : "Imperial Guard", deaths: empty ? 0 : 1, linesRead: empty ? 0 : 5120,
      fight: { startedAt: empty ? null : "21:06:02.010", damage: empty ? 0 : damage, healing: 52000, taken: 11200, hits: 88, crits: 31, biggestHit: 48210 },
    },
  };
}

const fights = (): Entry[] =>
  empty ? [] : Array.from({ length: 14 }, (_, i) => ({
    ended: begin - i * 1000 * 60 * (i < 6 ? 7 : 190), seconds: 31 + ((i * 53) % 240), character: "Kaelen Voss", discipline: "Folie", role: i % 5 === 4 ? "heal" : "dps",
    area: ["Dromund Kaas", "Hammer Station", "Korriban"][i % 3], damage: (31 + ((i * 53) % 240)) * (15200 + ((i * 977) % 6000)), healing: 41000 + i * 82000, taken: 11200 * (i + 1),
    hits: 90, crits: 20 + i, biggestHit: 31000 + i * 1400,
  }));

export async function call(command: string, args?: Record<string, unknown>): Promise<unknown> {
  switch (command) {
    case "snapshot": return snapshot();
    case "get_config": return config;
    case "set_config": return (config = args?.config as Config);
    case "fights": return fights();
    case "status": return {
      serverError: empty ? "in use" : null, shortcutError: null, overlayUrl: "http://127.0.0.1:43187/overlay",
      update: { state: "disabled", version: null, percent: 0, error: null },
    } satisfies Status;
    case "has_password": return password;
    case "save_password": password = true; return null;
    case "forget_password": password = false; return null;
    case "diagnostics": return "Holocom demo";
    case "say": return Boolean(String(args?.text).trim());
    case "icon": throw new Error("no game");
    default: return null;
  }
}
