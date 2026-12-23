import assert from "node:assert/strict";
import test from "node:test";
import { ddsToPng } from "./dds";
import { swtorPathHash } from "./hashlittle";

test("swtor path hashes are stable and case-insensitive", () => {
  const path = "/resources/gfx/icons/larger/cc_ico_sorcerer.dds";
  assert.equal(swtorPathHash(path), swtorPathHash(path.toUpperCase()));
  assert.notEqual(swtorPathHash(path), swtorPathHash("/resources/gfx/icons/fg_emplogo.dds"));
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
