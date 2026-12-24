import assert from "node:assert/strict";
import test from "node:test";
import { DISCIPLINES } from "./catalog";
import { ddsToPng } from "./dds";
import { gameIconSources } from "./game-icons";
import { slugify, STYLE_LOGOS } from "./icons";
import { swtorPathHash } from "./hashlittle";

test("swtor path hashes match published archive keys", () => {
  assert.equal(swtorPathHash("/resources/en-us/str/abl.stb"), 0x8154956d54305b3bn);
  assert.equal(swtorPathHash("/resources/systemgenerated/client.gom"), 0x6107069db7c70d58n);
  assert.equal(
    swtorPathHash("/resources/gfx/icons/larger/cc_ico_sorcerer.dds"),
    swtorPathHash("\\resources\\gfx\\icons\\larger\\cc_ico_sorcerer.dds"),
  );
});

test("every style, discipline, faction, and role maps to a game texture", () => {
  for (const style of STYLE_LOGOS) {
    assert.equal(gameIconSources(style.slug).length, 1);
    assert.match(gameIconSources(style.slug)[0], /\/resources\/gfx\/icons\/larger\/cc_ico_/);
  }
  for (const discipline of DISCIPLINES) {
    const sources = gameIconSources(`discipline-${slugify(discipline.name)}`);
    assert.equal(sources.length, 1, discipline.name);
    assert.match(sources[0], /^\/resources\/gfx\/icons\/[a-z0-9_]+\.dds$/);
  }
  assert.ok(gameIconSources("empire").includes("/resources/gfx/heraldry/icon/fg_emplogo.dds"));
  assert.ok(gameIconSources("republic").includes("/resources/gfx/heraldry/icon/fg_replogo.dds"));
  assert.deepEqual(gameIconSources("tank"), ["/resources/gfx/icons/character/role_tank.dds"]);
  assert.deepEqual(gameIconSources("heal"), ["/resources/gfx/icons/character/role_heal.dds"]);
  assert.deepEqual(gameIconSources("dps"), ["/resources/gfx/icons/character/role_dps.dds"]);
});

test("an uncompressed DDS icon becomes a PNG", () => {
  const dds = Buffer.alloc(128 + 4);
  dds.write("DDS ", 0, 4, "ascii");
  dds.writeUInt32LE(124, 4);
  dds.writeUInt32LE(1, 12);
  dds.writeUInt32LE(1, 16);
  dds.writeUInt32LE(32, 88);
  dds[128] = 10;
  dds[129] = 20;
  dds[130] = 30;
  dds[131] = 255;
  const png = ddsToPng(dds);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
});
