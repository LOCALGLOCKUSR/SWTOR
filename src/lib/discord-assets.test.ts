import assert from "node:assert/strict";
import test from "node:test";
import { encodePng } from "./dds";
import { discordAssetKey, discordAssetNames, presenceImage, rememberUploadedAssets } from "./discord-assets";
import { decodePng, fitSquarePng } from "./png";
import { buildActivity } from "./presence";
import { SAMPLE_LINES } from "./sample-log";
import { applyLog } from "./session";

test("every Discord asset key is unique and short enough", () => {
  const keys = discordAssetNames().map((name) => discordAssetKey(name));
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) {
    assert.ok(key.length <= 32, key);
    assert.match(key, /^[a-z0-9-]+$/);
  }
  assert.equal(discordAssetKey("discipline-technicien-du-bouclier"), "discipline-bouclier-tech");
});

test("presence keeps hosted emblems until Discord has the game logos", () => {
  rememberUploadedAssets([]);
  const state = applyLog(SAMPLE_LINES.slice(0, 7));
  const activity = buildActivity(state, "12:04");
  assert.match(presenceImage(activity.largeIcon), /discipline-folie\.png$/);
  assert.match(presenceImage(activity.smallIcon), /empire\.png$/);

  rememberUploadedAssets(["discipline-folie", "empire", "discipline-bouclier-tech"]);
  assert.equal(presenceImage(activity.largeIcon), "discipline-folie");
  assert.equal(presenceImage(activity.smallIcon), "empire");
  assert.equal(presenceImage("discipline-technicien-du-bouclier"), "discipline-bouclier-tech");
  rememberUploadedAssets([]);
});

test("a game icon PNG can be placed on a 1024 Discord canvas", () => {
  const rgba = Buffer.from([
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 255, 255,
  ]);
  const png = encodePng(2, 2, rgba);
  const decoded = decodePng(png);
  assert.equal(decoded.width, 2);
  assert.equal(decoded.rgba[0], 255);
  const square = decodePng(fitSquarePng(png, 1024));
  assert.equal(square.width, 1024);
  assert.equal(square.height, 1024);
  assert.equal(square.rgba[0], 255);
  assert.equal(square.rgba[3], 255);
  const last = (1023 * 1024 + 1023) * 4;
  assert.equal(square.rgba[last], 255);
  assert.equal(square.rgba[last + 1], 255);
});
