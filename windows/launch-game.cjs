const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const configPath = path.join(process.env.LOCALAPPDATA || "", "Holocom", "config.json");
const candidates = [
  process.env.HOLOCOM_GAME_PATH,
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "C:\\Program Files\\Steam\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "C:\\Program Files (x86)\\Electronic Arts\\BioWare\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "C:\\Program Files\\Electronic Arts\\BioWare\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
  "D:\\SteamLibrary\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient\\swtor.exe",
];

try {
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  if (config.gamePath) candidates.unshift(config.gamePath);
} catch {
  // First launch has no saved path yet.
}

const game = candidates.find((candidate) => candidate && fs.existsSync(candidate));
if (!game) {
  console.error("SWTOR introuvable");
  process.exit(1);
}

spawn(game, [], { detached: true, stdio: "ignore" }).unref();
