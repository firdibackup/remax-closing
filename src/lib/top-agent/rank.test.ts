import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEntries, buildMonths, changeOf, historyMonths, rankMonth, streakOf } from "./rank.ts";
import type { RekapLine } from "../closing/rekap.ts";

const line = (month: number, agent: string, gc: number, induk = "EAGLE", year = 2026): RekapLine => ({
  komisi_gross: gc, ma_name: agent, agent_id: `id-${agent}`, offices: { induk_name: induk, cabang_name: induk }, periods: { id: `p${month}`, month, year, status: "locked" },
});

test("peringkat satu bulan: GC semua kantor dijumlah, kantor utama yang tampil", () => {
  const rows = [line(1, "A", 60, "RITZ"), line(1, "A", 50, "JAYA"), line(1, "B", 100), line(2, "B", 999)];
  assert.deepEqual(rankMonth(rows, 2026, 1).map((r) => [r.ma, r.induk]), [["A", "RITZ"], ["B", "EAGLE"]]);
});

test("GC sama: closing lebih banyak dulu, lalu nama", () => {
  const rows = [line(1, "C", 100), line(1, "B", 100), line(1, "Z", 50), line(1, "Z", 50)];
  assert.deepEqual(rankMonth(rows, 2026, 1).map((r) => r.ma), ["Z", "B", "C"]);
});

test("nama di laporan: semua ejaan bulan itu, beda huruf besar/kecil dihitung satu", () => {
  const as = (month: number, ma_name: string): RekapLine => ({ ...line(month, "A", 10), ma_name });
  const rows = [as(1, "DEVI"), as(1, "Devianty Hidayat"), as(1, "devi "), as(2, "LAIN"), line(1, "B", 5)];
  assert.deepEqual(rankMonth(rows, 2026, 1).map((r) => r.reported), [["DEVI", "DEVIANTY HIDAYAT"], ["B"]]);
});

test("bulan yang belum terkunci jadi jeda, bukan dilewati", () => {
  const rows = [line(12, "A", 10, "EAGLE", 2025), line(2, "A", 10)];
  const m = buildMonths(rows, [{ year: 2025, month: 12 }, { year: 2026, month: 2 }]);
  assert.deepEqual(m.map((x) => [x.year, x.month, x.list?.length ?? null]), [[2025, 12, 1], [2026, 1, null], [2026, 2, 1]]);
  assert.equal(buildEntries(m, 2)[0].change.kind, "tanpa");
  assert.deepEqual(buildEntries(m, 2)[0].history, [1, null, 1]);
});

test("perubahan posisi terhadap bulan sebelumnya", () => {
  assert.deepEqual(changeOf([4, 2], true), { kind: "naik", n: 2 });
  assert.deepEqual(changeOf([1, 3], true), { kind: "turun", n: 2 });
  assert.equal(changeOf([3, 3], true).kind, "tetap");
  assert.equal(changeOf([null, 3], true).kind, "baru");
  assert.equal(changeOf([9, null, 3], true).kind, "kembali");
  assert.equal(changeOf([3], false).kind, "tanpa");
});

test("streak: posisi sama dulu, lalu tier terkecil; putus kalau sempat keluar", () => {
  assert.equal(streakOf([2, 2])?.label, "2 bulan di #2");
  assert.equal(streakOf([5, 4, 1])?.label, "3 bulan di Top 5");
  assert.equal(streakOf([8, 3])?.label, "2 bulan di Top 10");
  assert.equal(streakOf([1, null, 1]), null);
  assert.equal(streakOf([40, 30])?.label, "2 bulan di Top 100");
});

test("data publik tidak memuat GC", () => {
  const m = buildMonths([line(1, "A", 123456789)], [{ year: 2026, month: 1 }]);
  assert.ok(!JSON.stringify([m, buildEntries(m, 0), historyMonths(m, 0)]).includes("123456789"));
});
