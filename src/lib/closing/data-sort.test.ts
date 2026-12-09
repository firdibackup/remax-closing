import { test } from "node:test";
import assert from "node:assert/strict";
import { DATA_COLUMNS, byMonthOffice, byOfficeClosing, parseSides, parseSort, sortDataRows } from "./data-sort.ts";
import type { LineRow } from "@/lib/supabase/fetch-lines";

const row = (id: string, month: number, induk: string, komisi: number | null, ma: string | null) =>
  ({ id, periods: { id: "p", month, year: 2026, status: "open" }, offices: { induk_name: induk, cabang_name: induk }, komisi_gross: komisi, ma_name: ma }) as unknown as LineRow;
const rows = [row("a", 10, "EAGLE", 500, "budi"), row("b", 2, "_360", null, "Ani"), row("c", 10, "ALPHA", 2_000, null), row("d", 9, "eagle 2", 500, "Citra")];
const ids = (xs: LineRow[]) => xs.map((r) => r.id).join("");

test("urut per kolom, naik/turun; kosong selalu di bawah; stabil", () => {
  assert.equal(ids(sortDataRows(rows, parseSort("month", "asc"))), "bdac");
  assert.equal(ids(sortDataRows(rows, parseSort("month", "desc"))), "acdb");
  assert.equal(ids(sortDataRows(rows, parseSort("komisi", "desc"))), "cadb");
  assert.equal(ids(sortDataRows(rows, parseSort("komisi", "asc"))), "adcb");
  assert.equal(ids(sortDataRows(rows, parseSort("ma", "asc"))), "badc"); // huruf besar/kecil tidak berpengaruh
  assert.equal(ids(sortDataRows(rows, parseSort("office", "asc"))), "bcad");
});

test("kolom tidak dikenal = urutan asal; semua kolom tabel punya kunci unik", () => {
  assert.equal(parseSort("hapus", "asc"), null);
  assert.equal(ids(sortDataRows(rows, parseSort("x", "desc"))), "abcd");
  assert.equal(new Set(DATA_COLUMNS.map((c) => c.key)).size, 30);
  assert.equal(DATA_COLUMNS.filter((c) => c.side).length, 4);
  // kolom sisi tidak bisa jadi urutan kalau disembunyikan
  assert.equal(parseSort("unit_l", "desc", false), null);
  assert.deepEqual(parseSort("unit_l", "desc", true), { sort: "unit_l", dir: "desc" });
  assert.equal(parseSides("0"), false);
  assert.equal(parseSides(undefined), true);
});

test("laporan lengkap: urut bulan → office induk → kantor → tanggal", () => {
  const r = (id: string, month: number, induk: string, cab: string, tgl: string | null) =>
    ({ id, periods: { id: "p", month, year: 2026, status: "open" }, offices: { induk_name: induk, cabang_name: cab }, tanggal_transaksi: tgl }) as unknown as LineRow;
  const out = byMonthOffice([r("a", 10, "EAGLE", "EAGLE_PAKUWON", "2026-10-05"), r("b", 2, "PREMIER", "PREMIER_PIK", null), r("c", 10, "EAGLE", "EAGLE_CITRALAND", "2026-10-20"), r("d", 10, "_360", "_360", "2026-10-01"), r("e", 10, "EAGLE", "EAGLE_CITRALAND", "2026-10-02")]);
  assert.equal(out.map((x) => x.id).join(""), "bdeca");
});

test("laporan bulanan: urut kantor → nomor Closing ID (angka) → invoice; tanpa Closing ID di akhir kantornya", () => {
  const r = (id: string, induk: string, cab: string, code: string | null, inv: string | null = null, tgl = "2026-11-01") =>
    ({ id, offices: { induk_name: induk, cabang_name: cab }, closing_code: code, invoice_number: inv, tanggal_transaksi: tgl }) as unknown as LineRow;
  const out = byOfficeClosing([
    r("a", "HARVEST", "HARVEST", "C26F21055/0053"), r("b", "EAGLE", "EAGLE_PAKUWON", "C26F31002/0010"), r("c", "HARVEST", "HARVEST", null, null, "2026-11-02"),
    r("d", "EAGLE", "EAGLE_PAKUWON", "C26F31002/0009"), r("e", "EAGLE", "EAGLE_CITRALAND", "C26F31001/0200"), r("f", "HARVEST", "HARVEST", "C26F21055/0012", "I26F21055/0013"),
    r("g", "HARVEST", "HARVEST", "C26F21055/0012", "I26F21055/0012"), r("h", "HARVEST", "HARVEST", null, null, "2026-11-01"),
  ]);
  assert.equal(out.map((x) => x.id).join(""), "edbgfahc");
});
