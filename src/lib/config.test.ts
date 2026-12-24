import assert from "node:assert/strict";
import test from "node:test";
import { SHARED_DISCORD_APP_ID, discordAppIsShared, discordClientId } from "./config";

test("every player uses the shared Holocom Discord application", async () => {
  assert.equal(SHARED_DISCORD_APP_ID, "1584669114008604714");
  assert.equal(await discordAppIsShared(), true);
  assert.equal(await discordClientId(), "1584669114008604714");
});
