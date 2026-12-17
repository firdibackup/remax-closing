import { test } from "node:test";
import assert from "node:assert/strict";
import { areaSums, guessArea, UNKNOWN_AREA, UNKNOWN_KEC } from "./area.ts";

test("guessArea: nama daerah dan gedung dari alamat HARVEST", () => {
  assert.deepEqual(guessArea("Ruko Jl Mangga Besar VIII No.2A Jakarta Barat"), { kecamatan: "Taman Sari", kota: "Jakarta Barat" });
  assert.deepEqual(guessArea("Rumah Jl Kemanggisan Jaya No.3B"), { kecamatan: "Palmerah", kota: "Jakarta Barat" });
  assert.equal(guessArea("Apartemen Taman Anggrek Residence Tower Calypso")?.kecamatan, "Grogol Petamburan");
  assert.equal(guessArea("Ruko Komplek Greenville No.FB 15")?.kecamatan, "Kebon Jeruk");
  assert.equal(guessArea("DISEWAKAN RUKO DI GROGOL JAKARTA BARAT")?.kecamatan, "Grogol Petamburan");
});

test("guessArea: kata kunci terpanjang menang, kota saja kalau kecamatan tak dikenal, null kalau kosong", () => {
  assert.equal(guessArea("Rumah PIK 2 Cluster Tokyo")?.kecamatan, "Kosambi");
  assert.equal(guessArea("Ruko Golf Island PIK")?.kecamatan, "Penjaringan");
  assert.equal(guessArea("Kramat Jati Indah")?.kecamatan, "Kramat Jati");
  assert.deepEqual(guessArea("Apartemen Antah Berantah Jakarta Barat"), { kecamatan: UNKNOWN_KEC, kota: "Jakarta Barat" });
  assert.equal(guessArea("sewa apt tanglin 1527"), null);
  assert.equal(guessArea(null), null);
});

test("areaSums: kelompok per kecamatan, GC turun, tidak terbaca di akhir", () => {
  const s = areaSums([
    { alamat: "Tomang", komisi_gross: 10, psr: "S" },
    { alamat: "Grogol", komisi_gross: "5", psr: "R" },
    { alamat: "Kedoya", komisi_gross: 20, psr: "S" },
    { alamat: "xyz", komisi_gross: 99, psr: "S" },
  ]);
  assert.deepEqual(s.map((a) => [a.kecamatan, a.count, a.gc, a.jual]), [["Kebon Jeruk", 1, 20, 1], ["Grogol Petamburan", 2, 15, 1], [UNKNOWN_AREA, 1, 99, 1]]);
});
