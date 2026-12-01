import { test } from "node:test";
import assert from "node:assert/strict";
import { crossPeriodDuplicates, type SavedLine } from "./excel-dup.ts";

// Contoh: co-broke satu kantor (Parahyangan) di Excel Oktober = 2 baris (L dan S), masing-masing Rp4.000.000.
const genius = (agent: string, tanggal: string, komisi: number): SavedLine => ({
  agent_id: agent, tanggal_transaksi: tanggal, komisi_gross: komisi, closing_code: "C26F00000/0001", invoice_number: "I26F00000/0001",
  source: "genius", year: 2026, month: 10,
});

test("baris L dan S Excel cocok dengan baris Genius bulan lain milik agen masing-masing", () => {
  const rows = [
    { row: 1, agent_id: "sulastiyo", tanggal: "2026-10-26", komisi: 4_000_000 },
    { row: 2, agent_id: "yanita", tanggal: "2026-10-26", komisi: 4_000_000 },
  ];
  const hits = crossPeriodDuplicates(rows, [genius("sulastiyo", "2026-10-26", 4_000_000), genius("yanita", "2026-10-26", 4_000_000)]);
  assert.deepEqual(hits.map((h) => [h.row, h.line.agent_id, h.by]), [[1, "sulastiyo", "tanggal"], [2, "yanita", "tanggal"]]);
});

test("komisi sama (selisih ≤ Rp2) tetap ditandai walau tanggal beda atau kosong", () => {
  const hits = crossPeriodDuplicates([{ row: 3, agent_id: "a", tanggal: null, komisi: 4_000_001 }], [genius("a", "2026-10-26", 4_000_000)]);
  assert.deepEqual(hits.map((h) => h.by), ["komisi"]);
});

test("agen lain, atau agen sama dengan tanggal dan komisi beda, tidak ditandai", () => {
  const saved = [genius("a", "2026-10-26", 4_000_000)];
  assert.deepEqual(crossPeriodDuplicates([{ row: 1, agent_id: "b", tanggal: "2026-10-26", komisi: 4_000_000 }], saved), []);
  assert.deepEqual(crossPeriodDuplicates([{ row: 1, agent_id: "a", tanggal: "2026-11-02", komisi: 2_500_000 }], saved), []);
  assert.deepEqual(crossPeriodDuplicates([{ row: 1, agent_id: null, tanggal: "2026-10-26", komisi: 4_000_000 }], saved), []);
});
