import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_CABS, cabsLabel, parseCabs } from "./office-filter.ts";

test("parseCabs: satu/banyak kantor, unik, tanpa kosong, maksimal 5", () => {
  assert.deepEqual(parseCabs(undefined), []);
  assert.deepEqual(parseCabs(""), []);
  assert.deepEqual(parseCabs("MULYO"), ["MULYO"]);
  assert.deepEqual(parseCabs(["A", " ", "B", "A"]), ["A", "B"]);
  assert.equal(parseCabs(["1", "2", "3", "4", "5", "6", "7"]).length, MAX_CABS);
  assert.equal(cabsLabel(["A", "B"]), "A + B");
});
