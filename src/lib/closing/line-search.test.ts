import { test } from "node:test";
import assert from "node:assert/strict";
import { lineHaystack, matchesSearch, searchTokens } from "./line-search.ts";
import type { LineRow } from "@/lib/supabase/fetch-lines";

const row = {
  offices: { induk_name: "EAGLE", cabang_name: "EAGLE_CITRALAND", office_code: "F31001" }, closing_code: "C26F31001/0229", invoice_number: "I26F31001/0227",
  bayar_via: "TUNAI/TRANSFER", res_comm: "RES", solo_cobroke: "Cobroke", psr: "R", lsl: "LS", ma_name: "LIKE GUNAWAN", alamat: "Ruko Citraland",
  kantor_cobroke: "PREMIER", ma_cobroke: "Devi", source: "genius", tanggal_transaksi: "2026-11-03", nilai_transaksi: 300000000, komisi_gross: 7500000,
} as unknown as LineRow;
const hay = lineHaystack(row, "3.5");
const hit = (q: string) => matchesSearch(hay, searchTokens(q));

test("cari di semua kolom, huruf besar/kecil & urutan kata bebas", () => {
  for (const q of ["f31001", "eagle", "citraland", "C26F31001/0229", "i26f31001/0227", "tunai", "res", "cobroke", "like gunawan", "gunawan like", "premier devi", "genius", "2026-11-03", "7500000", "7.500.000", "3,5%"]) {
    assert.ok(hit(q), q);
  }
});

test("semua kata harus cocok; kategori dikenali", () => {
  assert.ok(!hit("eagle 9%"));
  assert.ok(!hit("excel"));
  assert.ok(matchesSearch(lineHaystack(row, "9"), searchTokens("9%")));
  assert.deepEqual(searchTokens("  Eagle   RES "), ["eagle", "res"]);
  assert.ok(hit(""));
});
