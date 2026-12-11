import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStats, llcNumber, llcValue, nameMatches, nameScore, nameTokens, officeKey, parseStatCsv, serializeStatCsv, statCells, statKey, suggestAgents, type LineLite } from "./ytd.ts";

const CSV = "OFFICEID;LEGACYOFFICEID;OFFICENAME;ASSOCIATEID;ASSOCIATELEGACYID;ASSOCIATENAME;STATISTICSDATE;STATISTICSTYPE;STATISTICSSCOPE;CURRENCY;ACTIVE_FLAG;COMMISSIONAMOUNT;LISTING;LISTINGAMOUNT;SALE;SALEAMOUNT;TEAMID;TEAMNAME\r\n"
  + "100439739;R5520002;REMAX Golden Star;100060399;20503065;Luhur Vincent;2026-10-31;RES;YTD;IDR;ACTIVE;;;;;;;\r\n";

test("baca & tulis ulang CSV LLC tanpa mengubah format", () => {
  const f = parseStatCsv(CSV);
  assert.ok(typeof f !== "string");
  assert.equal(f.year, 2026);
  assert.equal(f.month, 10);
  assert.equal(serializeStatCsv(f), CSV);
  assert.match(parseStatCsv("a,b\n1,2") as string, /Kolom tidak ada/);
});

test("file berkoma (Agustus 2026): nama berkutip terbaca, ditulis ulang identik, angka desimal titik", () => {
  const csv = "OFFICEID,LEGACYOFFICEID,OFFICENAME,ASSOCIATEID,ASSOCIATELEGACYID,ASSOCIATENAME,STATISTICSDATE,STATISTICSTYPE,STATISTICSSCOPE,CURRENCY,ACTIVE_FLAG,COMMISSIONAMOUNT,LISTING,LISTINGAMOUNT,SALE,SALEAMOUNT,TEAMID,TEAMNAME\r\n"
    + "100439741,R5520004,REMAX Eagle,102399369,,\"Purnomo, SE Rony \",2026-08-31,RES,YTD,IDR,ACTIVE,,,,,,,\r\n";
  const f = parseStatCsv(csv);
  assert.ok(typeof f !== "string");
  assert.equal(f.sep, ",");
  assert.equal(f.month, 8);
  assert.equal(f.rows[0][5], "Purnomo, SE Rony ");
  assert.equal(f.rows[0].length, 18);
  assert.equal(serializeStatCsv(f), csv);
  assert.equal(llcNumber(17479729.5, ","), "17479729.5");
});

test("angka gaya LLC: desimal koma, tanpa ribuan", () => {
  assert.equal(llcNumber(30000000), "30000000");
  assert.equal(llcNumber(17479729.5), "17479729,5");
  assert.equal(llcNumber(72897846.6333), "72897846,63");
});

test("nama kantor file ↔ office induk", () => {
  assert.equal(officeKey("REMAX Golden Star"), officeKey("GOLDENSTAR"));
  assert.equal(officeKey("REMAX Green House"), officeKey("GREEN_HOUSE"));
  assert.equal(officeKey("REMAX 360"), officeKey("_360"));
});

test("nama associate ↔ agen: urutan bebas, kata ganda, satu kata tidak cukup untuk nama panjang", () => {
  assert.ok(nameMatches(nameTokens("Luhur Vincent"), nameTokens("VINCENT LUHUR")));
  assert.ok(nameMatches(nameTokens("Felindawati Felindawati"), nameTokens("FELINDAWATI")));
  assert.ok(nameMatches(nameTokens("Kardiana S,Psi Esther"), nameTokens("ESTHER KARDIANA S.PSI")));
  assert.ok(!nameMatches(nameTokens("Luhur William"), nameTokens("VINCENT LUHUR")));
  assert.ok(!nameMatches(nameTokens("Luhur Vincent"), nameTokens("VINCENT")));
  // ejaan beda satu huruf (kata ≥ 5 huruf)
  assert.ok(nameMatches(nameTokens("Saputra William Tirta"), nameTokens("WILIAM TIRTA")));
  assert.ok(nameMatches(nameTokens("Linawati Linawati"), nameTokens("LINAWATY LINAWATY")));
  assert.ok(!nameMatches(nameTokens("Devi Devi"), nameTokens("DEVIA FITRIANI")));
});

test("urutan saran pencocokan manual: nama yang mirip lebih dulu", () => {
  assert.ok(nameScore("REYNAKA PANGADI", "Pangadi Reynaka") > nameScore("REYNAKA PANGADI", "Lunardi Yanny"));
  assert.ok(nameScore("AGUS KURNIAWAN", "Kurniawan Agus S.") > 0.8);
});

// Angka dari laporan Oktober yang diisi HQ (REMAX Golden Star): Vincent RES 30 jt, LS sewa → 0/0, 15 jt/15 jt.
test("isi statistik: LS dibagi dua, sewa RES tidak dihitung, COMM dihitung, hanya s.d. bulan laporan & kantor itu", () => {
  const l = (o: Partial<LineLite>): LineLite => ({ agent_id: "v", induk: "GOLDENSTAR", month: 3, komisi_gross: 0, res_comm: "RES", lsl: "LS", psr: "S", ...o });
  const stats = computeStats([
    l({ komisi_gross: 30_000_000, psr: "R" }),
    l({ komisi_gross: 10_000_000, lsl: "L" }),
    l({ komisi_gross: 4_000_000, lsl: "s", psr: "P" }),
    l({ komisi_gross: 2_000_000, res_comm: "Comm", lsl: "S", psr: "R" }),
    l({ komisi_gross: 99, month: 11 }),
    l({ komisi_gross: 77, induk: "EAGLE" }),
  ], 10);
  assert.deepEqual(stats.get(statKey("GOLDENSTAR", "v", "RES")), { commission: 44_000_000, listing: 1, listingAmount: 25_000_000, sale: 1, saleAmount: 19_000_000 });
  assert.deepEqual(stats.get(statKey("GOLDENSTAR", "v", "COMM")), { commission: 2_000_000, listing: 0, listingAmount: 0, sale: 1, saleAmount: 2_000_000 });
  assert.deepEqual(statCells(stats.get(statKey("GOLDENSTAR", "v", "COMM"))), ["2000000", "0", "0", "1", "2000000"]);
  assert.deepEqual(statCells(undefined), ["", "", "", "", ""]);
});

test("angka sel LLC → number untuk XLSX", () => {
  assert.equal(llcValue("17479729,5"), 17479729.5);
  assert.equal(llcValue("17479729.5"), 17479729.5);
  assert.equal(llcValue("3"), 3);
  assert.equal(llcValue(""), null);
});

test("suggestAgents: saran urut paling mirip, pilih otomatis hanya kalau jelas", () => {
  const c = (id: string, n: string, sameOffice = false, gc = 0, nick?: string) => ({ id, names: [n], nick, sameOffice, gc });
  const r = suggestAgents("SANTOSO WILIAM", [c("a", "WILLIAM SANTOSO", true, 5), c("b", "WILLY SANTOSA"), c("x", "BUDI HARTONO")]);
  assert.equal(r.ids[0], "a");
  assert.ok(!r.ids.includes("x"));
  assert.equal(r.pick, "a");
  // Dua kandidat sama mirip: hanya disarankan, tidak dipilih otomatis.
  const t = suggestAgents("SRI WAHYUNI", [c("p", "SRI WAHYUNI"), c("q", "SRI WAHYUNI")]);
  assert.deepEqual([t.ids.length, t.pick], [2, null]);
  // Hanya satu kata sama (marga) bukan saran; nama panggilan saja tidak dipilih otomatis.
  assert.deepEqual(suggestAgents("Kurniawan Rendi", [c("v", "VERAWATI KURNIAWAN")]), { ids: [], pick: null });
  assert.equal(suggestAgents("Novita", [c("n", "NOVITA SUTANTO", false, 0, "NOVITA")]).pick, null);
  // Beda spasi saja tetap disarankan.
  assert.deepEqual(suggestAgents("Wulansari Wulansari", [c("w", "WULAN SARI")]).ids, ["w"]);
});
