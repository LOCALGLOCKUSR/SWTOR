import assert from "node:assert/strict";
import test from "node:test";
import { bubbleDuration, parseSay, SAY_MAX } from "./say";

test("trims and keeps a plain message", () => {
  assert.deepEqual(parseSay("  Salut,   bien et toi ?  "), { to: null, text: "Salut, bien et toi ?" });
});

test("reads a leading @name as the recipient", () => {
  assert.deepEqual(parseSay("@Lammy gg"), { to: "Lammy", text: "gg" });
});

test("rejects empty or non-text input", () => {
  assert.equal(parseSay("   "), null);
  assert.equal(parseSay(12), null);
});

test("cuts long messages and bounds the duration", () => {
  assert.equal(parseSay("a".repeat(500))?.text.length, SAY_MAX);
  assert.equal(bubbleDuration("ok"), 5000);
  assert.equal(bubbleDuration("a".repeat(SAY_MAX)), 12000);
});
