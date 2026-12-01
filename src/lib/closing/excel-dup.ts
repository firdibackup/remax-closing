// Upload Excel tidak punya nomor invoice, jadi transaksi yang sudah tercatat di bulan lain (mis. co-broke yang
// diinput kantor lain lewat Closing ID → baris kantor ini ikut tersimpan) tidak tertangkap cek per invoice.
// Cocokkan per baris: agen sama di kantor sama, dan tanggal transaksi sama atau komisi gross sama (selisih ≤ Rp2).
// Co-broke satu kantor (baris L dan S, dua agen) dicocokkan per agen, jadi tidak saling menandai.
// ponytail: heuristik → hanya peringatan + konfirmasi; dua transaksi sah agen yang sama berkomisi sama ikut tertandai.

export type FileRowKey = { row: number; agent_id: string | null; tanggal: string | null; komisi: number };
export type SavedLine = {
  agent_id: string | null; tanggal_transaksi: string | null; komisi_gross: number | string;
  closing_code: string | null; invoice_number: string | null; source: string; year: number; month: number;
};
export type DupHit = { row: number; line: SavedLine; by: "tanggal" | "komisi" };

const TOLERANCE = 2;

export function crossPeriodDuplicates(rows: FileRowKey[], saved: SavedLine[]): DupHit[] {
  const out: DupHit[] = [];
  for (const r of rows) {
    if (!r.agent_id) continue;
    for (const line of saved) {
      if (line.agent_id !== r.agent_id) continue;
      const by = r.tanggal && line.tanggal_transaksi === r.tanggal ? "tanggal"
        : Math.abs(Number(line.komisi_gross) - r.komisi) <= TOLERANCE ? "komisi" : null;
      if (by) out.push({ row: r.row, line, by });
    }
  }
  return out;
}
