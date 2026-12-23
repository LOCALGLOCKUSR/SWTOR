import assert from "node:assert/strict";
import test from "node:test";
import { buildActivity } from "./presence";
import { SAMPLE_LINES } from "./sample-log";
import { applyLog, emptySession } from "./session";
import { splitRecord } from "./parser";

test("splitRecord keeps empty fields", () => {
  const record = splitRecord(SAMPLE_LINES[0]);
  assert.ok(record);
  assert.equal(record?.target, "");
  assert.equal(record?.ability, "");
});

test("sample log confirms identity, style, faction and fight stats", () => {
  const state = applyLog(SAMPLE_LINES.slice(0, 9));
  assert.equal(state.characterName, "Kaelen Voss");
  assert.equal(state.server, "Darth Malgus");
  assert.equal(state.style, "Sorcier");
  assert.equal(state.discipline, "Folie");
  assert.equal(state.role, "dps");
  assert.equal(state.faction, "empire");
  assert.equal(state.origin, "Inquisiteur Sith");
  assert.equal(state.companion, "Khem Val");
  assert.equal(state.inCombat, false);
  assert.equal(state.target, null);
  assert.equal(state.fight.damage, 26300 + 23200);
  assert.equal(state.fight.taken, 11200);
  assert.equal(state.fight.crits, 1);
});

test("a shared capital name does not set faction", () => {
  const state = applyLog(SAMPLE_LINES.slice(0, 2));
  assert.equal(state.area, "Dromund Kaas");
  assert.equal(state.faction, null);
});

test("combat style alone does not set faction", () => {
  const state = emptySession();
  applyLog(
    [
      "[21:04:11.240] [@Ryn Sol#1|(1.00,1.00,1.00,1.00)|(1000/1000)] [] [] [DisciplineChanged {836045448953665}: Commando {16141067504602942620}/Médecine de guerre {2031339142381637}]",
    ],
    state,
  );
  assert.equal(state.style, "Commando");
  assert.equal(state.role, "heal");
  assert.equal(state.faction, null);
});

test("presence lines stay within Discord limits", () => {
  const state = applyLog(SAMPLE_LINES.slice(0, 7));
  const activity = buildActivity(state, "12:04");
  assert.ok(activity.details.length <= 128);
  assert.ok(activity.state.length <= 128);
  assert.match(activity.details, /DPS/);
  assert.match(activity.state, /En combat/);
  assert.match(activity.largeImage, /discipline-folie\.png$/);
  assert.match(activity.smallImage, /empire\.png$/);
  assert.ok(activity.largeImage.length <= 300);
  assert.ok(activity.smallImage.length <= 300);
});
