import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupZipLocation } from "../src/lib/zip-location.ts";
import { validLocation } from "../src/lib/event-location.ts";

test("bundled ZIP lookup preserves leading zeros, city/state and a representative pin", () => {
  const { location } = lookupZipLocation("01001");
  assert.ok(location);
  assert.equal(location.zip, "01001");
  assert.equal(location.address, "Agawam, MA · ZIP 01001");
  assert.ok(validLocation(location));
  assert.ok(Math.abs(location.latitude - 42.07) < 0.2);
});

test("ZIP lookup distinguishes malformed and unsupported codes", () => {
  for (const zip of ["1001", "01001-1234", "x1001", "０１００１"]) {
    assert.match(lookupZipLocation(zip).error ?? "", /five-digit/);
  }
  assert.match(lookupZipLocation("00000").error ?? "", /not in our location data/);
});
