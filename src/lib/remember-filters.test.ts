import { test } from "node:test";
import assert from "node:assert/strict";
import { rememberFilters } from "./remember-filters.ts";

const jar = (c: Record<string, string>) => (n: string) => c[n];

test("URL dengan filter disimpan: filter halaman + tahun/bulan bersama; _rsc diabaikan", () => {
  const r = rememberFilters("/laporan", new URLSearchParams("tahun=2026&bulan=11&kat=9&cab=MULYO&_rsc=x"), jar({}));
  assert.deepEqual(r.set, [["flt_laporan", "kat=9&cab=MULYO"], ["flt_periode", "tahun=2026&bulan=11"]]);
  assert.equal(r.redirect, undefined);
});

test("URL tanpa filter dialihkan ke pilihan terakhir; bulan bersama dipakai halaman lain", () => {
  const c = jar({ flt_laporan: "kat=9&cab=MULYO", flt_periode: "tahun=2026&bulan=11" });
  assert.equal(rememberFilters("/laporan", new URLSearchParams(""), c).redirect, "/laporan?tahun=2026&bulan=11&kat=9&cab=MULYO");
  assert.equal(rememberFilters("/rekon", new URLSearchParams("_rsc=1"), c).redirect, "/rekon?tahun=2026&bulan=11");
  assert.equal(rememberFilters("/gc", new URLSearchParams(""), c).redirect, "/gc?tahun=2026");
});

test("filter beberapa kantor (?cab=A&cab=B) diingat semua", () => {
  const r = rememberFilters("/laporan", new URLSearchParams("tahun=2026&bulan=11&cab=A&cab=B"), jar({}));
  assert.deepEqual(r.set?.[0], ["flt_laporan", "cab=A&cab=B"]);
  assert.equal(rememberFilters("/laporan", new URLSearchParams(""), jar({ flt_laporan: "cab=A&cab=B" })).redirect, "/laporan?cab=A&cab=B");
});

test("ganti tahun saja tetap ingat bulan terakhir; halaman input & tanpa cookie tidak dialihkan", () => {
  const r = rememberFilters("/gc", new URLSearchParams("tahun=2025"), jar({ flt_periode: "tahun=2026&bulan=11" }));
  assert.deepEqual(r.set?.[1], ["flt_periode", "tahun=2025&bulan=11"]);
  assert.deepEqual(rememberFilters("/input", new URLSearchParams(""), jar({ flt_periode: "tahun=2026&bulan=11" })), {});
  assert.deepEqual(rememberFilters("/laporan", new URLSearchParams(""), jar({})), {});
});
