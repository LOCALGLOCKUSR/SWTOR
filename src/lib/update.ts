import { spawn } from "node:child_process";
import { access, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const RELEASE_API = "https://api.github.com/repos/LOCALGLOCKUSR/SWTOR/releases/latest";

export function parseVersion(value: string): number[] {
  return value
    .trim()
    .replace(/^v/i, "")
    .split(".")
    .map((part) => Number(part) || 0);
}

export function isNewerVersion(latest: string, current: string): boolean {
  const left = parseVersion(latest);
  const right = parseVersion(current);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return false;
}

export async function installedVersion(): Promise<string> {
  for (const file of [
    path.join(process.cwd(), "version.txt"),
    path.join(process.cwd(), "..", "version.txt"),
    path.join(process.cwd(), "package.json"),
  ]) {
    try {
      const raw = await readFile(/* turbopackIgnore: true */ file, "utf8");
      if (file.endsWith("package.json")) {
        const parsed = JSON.parse(raw) as { version?: string };
        if (parsed.version) return parsed.version;
      } else if (raw.trim()) {
        return raw.trim().replace(/^v/i, "");
      }
    } catch {
      // Try the next version file.
    }
  }
  return "0.0.0";
}

export async function latestPublishedVersion(): Promise<string | null> {
  try {
    const response = await fetch(RELEASE_API, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Holocom" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { tag_name?: string };
    return data.tag_name?.replace(/^v/i, "") ?? null;
  } catch {
    return null;
  }
}

export const UPDATE_ZIP = "https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip";

function installRoot(): string {
  return path.resolve(process.cwd(), "..");
}

function updateScript(root: string, zip: string): string {
  const safeRoot = root.replace(/'/g, "''");
  const safeZip = zip.replace(/'/g, "''");
  return [
    "$ErrorActionPreference = 'Stop'",
    `$Root = '${safeRoot}'`,
    `$Zip = '${safeZip}'`,
    "$Stage = Join-Path $env:TEMP 'Holocom-update'",
    "Start-Sleep -Seconds 2",
    "try {",
    "  Get-Process -Name Holocom,node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like \"$Root*\" } | Stop-Process -Force -ErrorAction SilentlyContinue",
    "  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }",
    "  Expand-Archive -Path $Zip -DestinationPath $Stage -Force",
    "  if (-not (Test-Path (Join-Path $Stage 'Holocom.exe'))) { throw 'Holocom archive is incomplete.' }",
    "  foreach ($name in @('app', 'runtime')) {",
    "    $target = Join-Path $Root $name",
    "    if (Test-Path $target) { Remove-Item $target -Recurse -Force }",
    "  }",
    "  Copy-Item -Path (Join-Path $Stage '*') -Destination $Root -Recurse -Force",
    "} catch {",
    "  $Log = Join-Path $env:LOCALAPPDATA 'Holocom\\holocom.log'",
    "  Add-Content -Path $Log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' Update failed: ' + $_.Exception.Message)",
    "}",
    "$env:HOLOCOM_SKIP_UPDATE = '1'",
    "Start-Process -FilePath (Join-Path $Root 'Holocom.exe') -WorkingDirectory $Root",
    "",
  ].join("\r\n");
}

export async function startWindowsUpdate(): Promise<void> {
  if (process.platform !== "win32") {
    throw new Error("Updates install from the Windows app.");
  }
  const root = installRoot();
  try {
    await access(path.join(root, "Holocom.exe"));
  } catch {
    throw new Error("Holocom is not installed in the expected folder.");
  }

  const current = await installedVersion();
  const latest = await latestPublishedVersion();
  if (!latest || !isNewerVersion(latest, current)) {
    throw new Error("Holocom is already up to date.");
  }

  const response = await fetch(UPDATE_ZIP, { signal: AbortSignal.timeout(5 * 60 * 1000) });
  if (!response.ok) throw new Error("The update could not be downloaded.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1_000_000 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("The downloaded update is incomplete.");
  }

  const zip = path.join(os.tmpdir(), "Holocom-Windows-update.zip");
  const script = path.join(os.tmpdir(), "holocom-update.ps1");
  await writeFile(zip, bytes);
  await writeFile(script, updateScript(root, zip), "utf8");
  spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  }).unref();
}
