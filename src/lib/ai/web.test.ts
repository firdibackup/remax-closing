import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSearch, webQuery } from "./web.ts";
import { parseAnswer } from "./answer.ts";

test("parseSearch: ambil judul/url/cuplikan, buang url ganda dan bukan http", () => {
  const body = {
    results: [
      { title: "Harga sewa naik", url: "https://www.contoh.id/a", snippet: "  Sewa   apartemen naik ", published_at: "2026-12-01T00:00:00Z" },
      { title: "Ganda", url: "https://www.contoh.id/a" },
      { title: "Jahat", url: "javascript:alert(1)" },
      { url: "https://berita.id/b", content: "isi halaman" },
    ],
  };
  assert.deepEqual(parseSearch(body), [
    { title: "Harga sewa naik", url: "https://www.contoh.id/a", host: "contoh.id", snippet: "Sewa apartemen naik", date: "2026-12-01" },
    { title: "berita.id", url: "https://berita.id/b", host: "berita.id", snippet: "isi halaman", date: null },
  ]);
  assert.throws(() => parseSearch({ error: "x" }), /tidak dikenal/);
});

test("webQuery: hanya kota, kecamatan, tahun (tanpa nama kantor/agen)", () => {
  assert.equal(webQuery("area", "", "Jakarta Barat", ["Grogol Petamburan", "Kebon Jeruk"], 2026), "perkembangan kawasan properti Grogol Petamburan Kebon Jeruk Jakarta Barat 2026");
  assert.equal(webQuery("area", "", "Bali", [], 2026), "perkembangan kawasan properti Bali 2026");
});

test("parseAnswer: judul, poin, nomor, paragraf", () => {
  const text = "## Ringkasan\nGC naik.\n\n**Temuan:**\n- satu [1]\n- dua\n1. a\n2) b\n```";
  assert.deepEqual(parseAnswer(text), [
    { kind: "h", text: "Ringkasan" },
    { kind: "p", text: "GC naik." },
    { kind: "h", text: "Temuan" },
    { kind: "ul", items: ["satu [1]", "dua"] },
    { kind: "ol", items: ["a", "b"] },
  ]);
});
