import assert from "node:assert/strict";
import test from "node:test";
import { steamLibraryPaths } from "./detect";
import { isNewerVersion } from "./update";

test("a higher published version is treated as an update", () => {
  assert.equal(isNewerVersion("v0.3.0", "0.2.3"), true);
  assert.equal(isNewerVersion("0.3.0", "0.3.0"), false);
  assert.equal(isNewerVersion("0.2.9", "0.3.0"), false);
});

test("Steam library folders are read from libraryfolders.vdf", () => {
  const paths = steamLibraryPaths('"path"\t\t"D:\\\\SteamLibrary"\n"path"\t\t"C:\\\\Program Files (x86)\\\\Steam"');
  assert.deepEqual(paths, ["D:\\SteamLibrary", "C:\\Program Files (x86)\\Steam"]);
});
