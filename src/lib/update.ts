import { readFile } from "node:fs/promises";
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
