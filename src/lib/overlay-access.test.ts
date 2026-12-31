import assert from "node:assert/strict";
import test from "node:test";
import { OBS_ORIGIN, overlayHeaders } from "./overlay-access";

test("the OBS local overlay may read the state", () => {
  assert.equal(overlayHeaders(OBS_ORIGIN)["Access-Control-Allow-Origin"], OBS_ORIGIN);
});

test("websites and opaque origins get no access", () => {
  for (const origin of ["https://example.com", "null", "http://absolute.example.com", null]) {
    assert.deepEqual(overlayHeaders(origin), {});
  }
});
