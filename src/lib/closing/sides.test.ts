import { test } from "node:test";
import assert from "node:assert/strict";
import { sidesOf } from "./sides.ts";

const r = (res_comm: string, solo_cobroke: string, psr: string, lsl: string, komisi_gross = 1_000_000) => sidesOf({ res_comm, solo_cobroke, psr, lsl, komisi_gross });

// Baris contoh dari sheet "Tabel LLC" (COMM/RES × Solo/Cobroke × P/S/R × L/S/LS → unit Listing, Selling).
test("unit sesuai Tabel LLC", () => {
  const cases: [string, string, string, string, number, number][] = [
    ["COMM", "Solo", "S", "LS", 1, 1], ["COMM", "Cobroke", "P", "L", 1, 0], ["COMM", "Cobroke", "S", "S", 0, 1],
    ["COMM", "Solo", "R", "LS", 1, 1], ["COMM", "Cobroke", "R", "L", 1, 0], ["COMM", "Cobroke", "R", "S", 0, 1],
    ["RES", "Solo", "P", "LS", 1, 1], ["RES", "Cobroke", "S", "L", 1, 0], ["RES", "Cobroke", "P", "S", 0, 1],
    ["RES", "Solo", "R", "LS", 0, 0], ["RES", "Cobroke", "R", "L", 0, 0], ["RES", "Cobroke", "R", "S", 0, 0],
    ["RES", "Lainnya (Refferal)", "S", "LS", 0, 0], ["comm", "solo", "r", "ls", 1, 1],
  ];
  for (const [t, s, p, l, uL, uS] of cases) {
    const x = r(t, s, p, l);
    assert.deepEqual([x.unitListing, x.unitSelling], [uL, uS], `${t}/${s}/${p}/${l}`);
  }
});

test("komisi listing/selling: LS dibagi dua, L/2L & S/2S penuh, sewa tetap dapat komisi", () => {
  assert.deepEqual(r("RES", "Solo", "R", "LS", 6_500_000), { unitListing: 0, komisiListing: 3_250_000, unitSelling: 0, komisiSelling: 3_250_000 });
  assert.deepEqual(r("COMM", "Cobroke", "R", "S", 2_125_000), { unitListing: 0, komisiListing: 0, unitSelling: 1, komisiSelling: 2_125_000 });
  assert.equal(r("RES", "Cobroke", "S", "2L").komisiListing, 1_000_000);
  assert.deepEqual(r("RES", "Solo", "S", ""), { unitListing: 0, komisiListing: 0, unitSelling: 0, komisiSelling: 0 });
});
