import assert from "node:assert/strict";
import test from "node:test";
import { DISCIPLINES } from "./catalog";
import { displayDiscipline, displayStyle } from "./labels";
import { buildActivity } from "./presence";
import { SAMPLE_LINES } from "./sample-log";
import { applyLog, emptySession, fightSeconds } from "./session";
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
  assert.equal(state.origin, "Sith Inquisitor");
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

test("a French combat log still identifies the character, faction and fight", () => {
  const state = applyLog([
    "[21:04:11.120] [@Serevra#689501114780001|(12.40,-3.10,4.00,88.00)|(616/616)] [] [] [ZoneOuverte {836045448953664}: Korriban {4611686087038969857}] (he3000) <v7.0.0b>",
    "[21:04:11.240] [@Serevra#689501114780001|(12.40,-3.10,4.00,88.00)|(616/616)] [] [] [DisciplineChangée {836045448953665}: Sorcier {16141067119934185414}/Éclairs {2031339142381586}]",
    "[21:06:02.010] [@Serevra#689501114780001|(40.10,-8.20,3.40,12.00)|(616/616)] [] [] [Événement {836045448945472}: EntréeEnCombat {836045448945489}]",
    "[21:06:03.110] [@Serevra#689501114780001|(40.10,-8.20,3.40,12.00)|(616/616)] [Mannequin {90001}:44001|(42.00,-8.00,3.40,190.00)|(142100/180000)] [Éclair de Force {10002}] [ApplyEffect {836045448945477}: Dégâts {836045448945501}] (26300 ~26300 energy {836045448940874})",
  ]);
  assert.equal(state.characterName, "Serevra");
  assert.equal(state.server, "Star Forge");
  assert.equal(state.area, "Korriban");
  assert.equal(state.faction, "empire");
  assert.equal(state.style, "Sorcier");
  assert.equal(state.discipline, "Éclairs");
  assert.equal(state.inCombat, true);
  assert.equal(state.fight.damage, 26300);
});

test("presence lines stay within Discord limits", () => {
  const state = applyLog(SAMPLE_LINES.slice(0, 7));
  const activity = buildActivity(state, "12:04");
  assert.ok(activity.details.length <= 128);
  assert.ok(activity.state.length <= 128);
  assert.match(activity.details, /DPS/);
  assert.match(activity.state, /In combat/);
  assert.match(activity.largeImage, /discipline-folie\.png$/);
  assert.match(activity.smallImage, /empire\.png$/);
  assert.ok(activity.largeImage.length <= 300);
  assert.ok(activity.smallImage.length <= 300);
});

test("combat style and discipline display in English", () => {
  const state = applyLog(SAMPLE_LINES.slice(0, 4));
  assert.equal(displayStyle(state.style), "Sorcerer");
  assert.equal(displayDiscipline(state.discipline), "Madness");
  for (const item of DISCIPLINES) {
    assert.ok(displayStyle(item.style), item.style);
    assert.ok(displayDiscipline(item.name), item.name);
    assert.doesNotMatch(displayStyle(item.style) ?? "", /[àâäéèêëïîôùûüç]/i);
    assert.doesNotMatch(displayDiscipline(item.name) ?? "", /[àâäéèêëïîôùûüç]/i);
  }
});

const DISCIPLINE_LINE = SAMPLE_LINES[1];
const AREA_LINE = SAMPLE_LINES[0];
const as = (line: string, player: string) => line.replace(/@[^|#]+#\d+/, player);

test("a group member changing discipline does not replace the local character", () => {
  const state = applyLog([...SAMPLE_LINES.slice(0, 2), as(DISCIPLINE_LINE, "@Group Mate#999")]);
  assert.equal(state.characterName, "Kaelen Voss");
  assert.equal(state.characterId, "689501114780001");
});

test("switching character forgets everything about the previous one", () => {
  const state = applyLog([...SAMPLE_LINES.slice(0, 9), as(AREA_LINE, "@Republic Alt#777")]);
  assert.equal(state.characterName, "Republic Alt");
  assert.equal(state.discipline, null);
  assert.equal(state.faction, null);
  assert.equal(state.origin, null);
  assert.equal(state.companion, null);
  assert.equal(state.sessionDamage, 0);
});

test("a fight that crosses midnight keeps its real length", () => {
  const state = emptySession();
  state.fight.startedAt = "23:59:50.000";
  state.fightEndedAt = "00:01:50.000";
  assert.equal(fightSeconds(state), 120);
});
