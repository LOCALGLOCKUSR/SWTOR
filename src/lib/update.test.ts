import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { newestLog, registryValues, resolveGamePath, steamLibraryPaths } from "./detect";
import { launchTargets, STEAM_APP_URL } from "./launch";
import { checksumFor, isNewerVersion, versionFromReleaseUrl } from "./update";

test("a higher published version is treated as an update", () => {
  assert.equal(isNewerVersion("v0.3.0", "0.2.3"), true);
  assert.equal(isNewerVersion("0.3.0", "0.3.0"), false);
  assert.equal(isNewerVersion("0.2.9", "0.3.0"), false);
});

test("Steam library folders are read from libraryfolders.vdf", () => {
  const paths = steamLibraryPaths('"path"\t\t"D:\\\\SteamLibrary"\n"path"\t\t"C:\\\\Program Files (x86)\\\\Steam"');
  assert.deepEqual(paths, ["D:\\SteamLibrary", "C:\\Program Files (x86)\\Steam"]);
});

test("the latest version is read from the release redirect", () => {
  assert.equal(versionFromReleaseUrl("https://github.com/LOCALGLOCKUSR/SWTOR/releases/tag/v0.8.1"), "0.8.1");
  assert.equal(versionFromReleaseUrl("https://github.com/LOCALGLOCKUSR/SWTOR/releases"), null);
  assert.equal(versionFromReleaseUrl(null), null);
});

test("the checksum of the requested file is used", () => {
  const sums = `${"a".repeat(64)}  Holocom-Setup.exe\r\n${"B".repeat(64)}  Holocom-Windows.zip\r\n`;
  assert.equal(checksumFor(sums, "Holocom-Windows.zip"), "b".repeat(64));
  assert.equal(checksumFor(sums, "other.zip"), null);
});

test("registry output is read whatever the number of spaces in the path", () => {
  const output = "\r\nHKEY_CURRENT_USER\\Software\\Valve\\Steam\r\n    SteamPath    REG_SZ    e:/my games/steam\r\n\r\n";
  assert.deepEqual(registryValues(output, "steampath"), ["e:/my games/steam"]);
  assert.deepEqual(registryValues(output, "InstallPath"), []);
});

test("Steam installs start through Steam, the others through the official launcher", () => {
  assert.equal(launchTargets("D:\\SteamLibrary\\steamapps\\common\\Star Wars - The Old Republic\\swtor\\retailclient/swtor.exe")[0], STEAM_APP_URL);
  assert.equal(launchTargets("E:\\Jeux\\SWTOR\\swtor\\retailclient\\swtor.exe")[0], "E:\\Jeux\\SWTOR\\launcher.exe");
});

test("the game is accepted from its folder, its launcher or swtor.exe", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "holocom-"));
  try {
    const retail = path.join(root, "swtor", "retailclient");
    const exe = path.join(retail, "swtor.exe");
    await mkdir(retail, { recursive: true });
    await writeFile(exe, "");
    for (const input of [root, `"${root}"`, path.join(root, "launcher.exe"), path.join(root, "swtor"), retail, exe]) {
      assert.equal(await resolveGamePath(input), exe);
    }
    assert.equal(await resolveGamePath(os.tmpdir()), null);

    await writeFile(path.join(root, "combat_2026-12-30_23_00_00_000001.txt"), "");
    await writeFile(path.join(root, "combat_2026-12-31_18_00_00_000001.txt"), "");
    assert.equal(await newestLog(root), path.join(root, "combat_2026-12-31_18_00_00_000001.txt"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
