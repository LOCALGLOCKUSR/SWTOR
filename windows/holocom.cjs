const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const exe = path.join(ROOT, "Holocom.exe");
const play = process.argv.includes("--play");

if (!fs.existsSync(exe)) {
  console.error("Holocom.exe est introuvable.");
  process.exit(1);
}

spawn(exe, play ? ["--play"] : [], {
  cwd: ROOT,
  detached: true,
  stdio: "ignore",
  windowsHide: true,
}).unref();
