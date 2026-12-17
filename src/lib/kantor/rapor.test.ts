import { test } from "node:test";
import assert from "node:assert/strict";
import { activeByOffice, agentLines, composition, kotaSums, median, monthly, NO_KOTA, officeSums, rankOf, type RAgent, type RLine, type ROffice } from "./rapor.ts";

const l = (cabang: string, month: number, gc: number, agent: string | null, extra: Partial<RLine> = {}): RLine => ({
  cabang_id: cabang, agent_id: agent, ma_name: agent ? agent.toUpperCase() : "TANPA ID", komisi_gross: gc, psr: "S", res_comm: "RES", solo_cobroke: "Solo", periods: { month }, ...extra,
});
const ag = (id: string, status = "aktif"): RAgent => ({ id, name: id, employee_code: `A-${id}`, status });

test("nilai tengah ganjil dan genap", () => {
  assert.equal(median([]), 0);
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test("per bulan: GC, transaksi, dan agen unik", () => {
  const m = monthly([l("o", 1, 100, "a"), l("o", 1, 50, "a"), l("o", 2, 10, null)]);
  assert.deepEqual([m.gc[0], m.count[0], m.agents[0], m.agents[1]], [150, 2, 1, 1]);
});

test("agen aktif = penempatan terakhir, resign tidak ikut", () => {
  const map = activeByOffice([ag("a"), ag("b"), ag("c", "resign")], [
    { agent_id: "a", office_id: "o1", start_date: "2026-01-01" }, { agent_id: "a", office_id: "o2", start_date: "2026-06-01" },
    { agent_id: "b", office_id: "o1", start_date: "2026-01-01" }, { agent_id: "c", office_id: "o1", start_date: "2026-01-01" },
  ]);
  assert.deepEqual(map.get("o1")?.map((x) => x.id), ["b"]);
  assert.deepEqual(map.get("o2")?.map((x) => x.id), ["a"]);
});

test("daftar agen: tahun ini s.d. bulan laporan, status closing, agen aktif tanpa closing", () => {
  const byId = new Map([["a", ag("a")], ["b", ag("b")], ["c", ag("c")]]);
  const rows = agentLines([l("o", 11, 300, "a"), l("o", 9, 100, "b"), l("o", 12, 999, "b"), l("o", 2, 100, null)], 11, [ag("a"), ag("b"), ag("c")], byId);
  assert.deepEqual(rows.map((r) => [r.name, r.gc, r.state]), [["a", 300, "bulan_ini"], ["b", 100, "baru_baru_ini"], ["TANPA ID", 100, "lama"], ["c", 0, "belum"]]);
  assert.equal(rows[0].share, 0.6);
});

test("komposisi: R = sewa, huruf kecil dan kosong tetap terbaca", () => {
  const c = composition([l("o", 1, 10, "a", { psr: "r" }), l("o", 1, 10, "a", { psr: "P", res_comm: "Comm", solo_cobroke: "cobroke " }), l("o", 1, 10, "a", { psr: null, res_comm: null, solo_cobroke: "Lainnya" })]);
  assert.deepEqual(c.jualSewa.map((x) => x.label).sort(), ["Jual", "Sewa", "Tidak diisi"]);
  assert.deepEqual(c.resComm.find((x) => x.label === "Komersial")?.count, 1);
  assert.deepEqual(c.soloCobroke.map((x) => x.label).sort(), ["Cobroke", "Lainnya", "Solo"]);
});

test("ringkasan kantor, peringkat, dan wilayah per kota", () => {
  const offices: ROffice[] = [
    { id: "o1", cabang_name: "A", induk_name: "A", kota: "Surabaya" },
    { id: "o2", cabang_name: "B", induk_name: "B", kota: "Surabaya" },
    { id: "o3", cabang_name: "C", induk_name: "C", kota: null },
  ];
  const active = new Map([["o1", [ag("a"), ag("x")]], ["o2", [ag("b")]]]);
  const sums = officeSums([l("o1", 1, 300, "a"), l("o1", 2, 100, "x"), l("o2", 2, 200, "b"), l("o2", 12, 500, "b")], offices, 11, active);
  const o1 = sums.find((s) => s.id === "o1")!;
  assert.deepEqual([o1.gc, o1.count, o1.topShare, o1.top2Share, o1.avgTx, o1.productive], [400, 2, 0.75, 1, 200, 1]);
  assert.deepEqual(rankOf(sums, "o2"), { rank: 2, of: 2 });
  assert.deepEqual(rankOf(sums, "o3"), { rank: null, of: 2 });
  const k = kotaSums(sums);
  assert.deepEqual(k.map((x) => [x.kota, x.offices, x.gc, x.active, x.perAgent]), [["Surabaya", 2, 600, 3, 200], [NO_KOTA, 1, 0, 0, 0]]);
  assert.equal(k[0].share, 1);
});
