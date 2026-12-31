import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { access, copyFile, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const RELEASES = "https://github.com/LOCALGLOCKUSR/SWTOR/releases";
const PACKAGE = "Holocom-Windows.zip";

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

/** Reads the version from the address that /releases/latest redirects to. */
export function versionFromReleaseUrl(location: string | null): string | null {
  return location?.match(/\/releases\/tag\/v?(\d+(?:\.\d+)*)$/)?.[1] ?? null;
}

/** Finds the SHA-256 of one file in the text of SHA256SUMS.txt. */
export function checksumFor(sums: string, name: string): string | null {
  for (const line of sums.split(/\r?\n/)) {
    const match = line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/i);
    if (match && match[2] === name) return match[1].toLowerCase();
  }
  return null;
}

const FOUND_CACHE_MS = 30 * 60_000;
const FAILED_CACHE_MS = 5 * 60_000;
let latestCheck: { at: number; value: string | null } | null = null;

export async function latestPublishedVersion(): Promise<string | null> {
  const keep = latestCheck?.value ? FOUND_CACHE_MS : FAILED_CACHE_MS;
  if (latestCheck && Date.now() - latestCheck.at < keep) return latestCheck.value;
  let value: string | null = null;
  try {
    // The website redirect is not subject to the GitHub API limit of 60 requests per hour.
    const response = await fetch(`${RELEASES}/latest`, {
      method: "HEAD",
      redirect: "manual",
      headers: { "User-Agent": "Holocom" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    value = versionFromReleaseUrl(response.headers.get("location"));
  } catch {
    // Offline: the installed version keeps working.
  }
  latestCheck = { at: Date.now(), value };
  return value;
}

function installRoot(): string {
  return path.resolve(process.cwd(), "..");
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30 * 60_000) });
  if (!response.ok) throw new Error("The update could not be downloaded. Try again in a few minutes.");
  return Buffer.from(await response.arrayBuffer());
}

let installing = false;

export async function startWindowsUpdate(): Promise<void> {
  if (process.platform !== "win32") {
    throw new Error("Updates install from the Windows app.");
  }
  if (installing) throw new Error("The update is already being downloaded.");
  installing = true;
  try {
    const root = installRoot();
    try {
      await access(path.join(root, "Holocom.exe"));
    } catch {
      throw new Error("Holocom is not installed in the expected folder.");
    }

    const latest = await latestPublishedVersion();
    if (!latest || !isNewerVersion(latest, await installedVersion())) {
      throw new Error("Holocom is already up to date.");
    }

    const base = `${RELEASES}/download/v${latest}`;
    const expected = checksumFor((await download(`${base}/SHA256SUMS.txt`)).toString("utf8"), PACKAGE);
    const bytes = await download(`${base}/${PACKAGE}`);
    if (!expected || createHash("sha256").update(bytes).digest("hex") !== expected) {
      throw new Error("The downloaded update is damaged. Try again.");
    }

    const zip = path.join(os.tmpdir(), "Holocom-Windows-update.zip");
    const script = path.join(os.tmpdir(), "holocom-update.ps1");
    await writeFile(zip, bytes);
    await copyFile(/* turbopackIgnore: true */ path.join(root, "update.ps1"), script);
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Root", root, "-Zip", zip],
      { cwd: os.tmpdir(), detached: true, stdio: "ignore", windowsHide: true },
    );
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", () => reject(new Error("Windows could not start the update.")));
    });
    child.unref();
  } finally {
    installing = false;
  }
}
