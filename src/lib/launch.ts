import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";

export const STEAM_APP_URL = "steam://rungameid/1286830";

/** SWTOR needs its launcher to sign in: Steam starts its own, other installs have launcher.exe. */
export function launchTargets(gamePath: string): string[] {
  const root = path.win32.resolve(path.win32.dirname(gamePath), "..", "..");
  const launcher = path.win32.join(root, "launcher.exe");
  return /[\\/]steamapps[\\/]common[\\/]/i.test(gamePath) ? [STEAM_APP_URL, launcher] : [launcher, gamePath];
}

/** `start` goes through the Windows shell, which can ask for administrator rights when needed. */
function open(target: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("cmd.exe", ["/d", "/s", "/c", `"start "" "${target.replace(/"/g, "")}""`], {
      cwd: target.startsWith("steam:") ? undefined : path.win32.dirname(target),
      stdio: "ignore",
      windowsHide: true,
      windowsVerbatimArguments: true,
    });
    child.once("error", reject);
    child.once("exit", (code) => (code ? reject(new Error("SWTOR could not be launched.")) : resolve()));
  });
}

export async function launchGame(gamePath: string): Promise<string> {
  let failure: unknown = new Error("SWTOR could not be launched.");
  for (const target of launchTargets(gamePath)) {
    try {
      if (!target.startsWith("steam:")) await access(/* turbopackIgnore: true */ target);
      await open(target);
      return target;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
