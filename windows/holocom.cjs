const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = __dirname;
const NODE = path.join(ROOT, "runtime", "node.exe");
const APP = path.join(ROOT, "app");
const PORT = 43187;
const play = process.argv.includes("--play");

function installedVersion() {
  try {
    return fs.readFileSync(path.join(ROOT, "version.txt"), "utf8").trim().replace(/^v/i, "");
  } catch {
    return "0.0.0";
  }
}

function newer(latest, current) {
  const left = latest.replace(/^v/i, "").split(".").map((part) => Number(part) || 0);
  const right = current.replace(/^v/i, "").split(".").map((part) => Number(part) || 0);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const a = left[index] || 0;
    const b = right[index] || 0;
    if (a !== b) return a > b;
  }
  return false;
}

async function fetchWithTimeout(url, options = {}, ms = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function serverReady() {
  try {
    const response = await fetchWithTimeout(`http://127.0.0.1:${PORT}/api/state`, {}, 1500);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await serverReady()) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

function writeUpdateScript(zip, relaunch) {
  const script = path.join(os.tmpdir(), "holocom-update.ps1");
  fs.writeFileSync(
    script,
    [
      '$ErrorActionPreference = "Stop"',
      `$Root = ${JSON.stringify(ROOT)}`,
      `$Zip = ${JSON.stringify(zip)}`,
      '$Stage = Join-Path $env:TEMP "Holocom-update"',
      `$Relaunch = ${JSON.stringify(relaunch)}`,
      "Start-Sleep -Seconds 2",
      "try {",
      '  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Root*" } | Stop-Process -Force -ErrorAction SilentlyContinue',
      "  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }",
      "  Expand-Archive -Path $Zip -DestinationPath $Stage -Force",
      '  if (-not (Test-Path (Join-Path $Stage "holocom.cjs"))) { throw "Archive Holocom incomplete." }',
      '  foreach ($name in @("app", "runtime")) {',
      "    $target = Join-Path $Root $name",
      "    if (Test-Path $target) { Remove-Item $target -Recurse -Force }",
      "  }",
      '  Copy-Item -Path (Join-Path $Stage "*") -Destination $Root -Recurse -Force',
      "} catch {",
      '  Write-Host "Mise a jour impossible, Holocom redemarre la version deja installee."',
      "}",
      '$env:HOLOCOM_SKIP_UPDATE = "1"',
      "Start-Process -FilePath (Join-Path $Root $Relaunch) -WorkingDirectory $Root",
      "",
    ].join("\r\n"),
  );
  return script;
}

async function maybeUpdate() {
  if (process.env.HOLOCOM_SKIP_UPDATE === "1" || process.platform !== "win32") return false;
  try {
    const response = await fetchWithTimeout("https://api.github.com/repos/LOCALGLOCKUSR/SWTOR/releases/latest", {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Holocom" },
    });
    if (!response.ok) return false;
    const release = await response.json();
    const latest = String(release.tag_name || "");
    if (!newer(latest, installedVersion())) return false;

    const zipResponse = await fetchWithTimeout(
      "https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip",
      {},
      120000,
    );
    if (!zipResponse.ok) return false;
    const bytes = Buffer.from(await zipResponse.arrayBuffer());
    if (bytes.length < 1_000_000 || bytes.subarray(0, 2).toString() !== "PK") return false;

    const zip = path.join(os.tmpdir(), "Holocom-Windows-update.zip");
    fs.writeFileSync(zip, bytes);
    const relaunch = play ? "Play-SWTOR.cmd" : "Holocom.cmd";
    const script = writeUpdateScript(zip, relaunch);
    spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], {
      detached: true,
      stdio: "ignore",
    }).unref();
    return true;
  } catch {
    return false;
  }
}

function launchGame() {
  return new Promise((resolve, reject) => {
    const child = spawn(NODE, [path.join(ROOT, "launch-game.cjs")], { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error("SWTOR introuvable. Indique le chemin de swtor.exe dans Holocom."));
    });
  });
}

async function main() {
  if (await maybeUpdate()) return;

  if (!(await serverReady())) {
    spawn(NODE, [path.join(APP, "server.js")], {
      cwd: APP,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: {
        ...process.env,
        HOLOCOM_AUTO: "1",
        PORT: String(PORT),
        HOSTNAME: "127.0.0.1",
      },
    }).unref();
    const ready = await waitForServer();
    if (!ready) {
      console.error("Holocom n'a pas demarre.");
      process.exit(1);
    }
  }

  spawn("cmd.exe", ["/c", "start", "", `http://127.0.0.1:${PORT}`], { detached: true, stdio: "ignore" }).unref();
  if (play) await launchGame();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
