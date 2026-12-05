// Upload Excel tidak punya nomor invoice, jadi transaksi yang sudah tercatat di bulan lain (mis. co-broke yang
// diinput kantor lain lewat Closing ID → baris kantor ini ikut tersimpan) tidak tertangkap cek per invoice.
// Cocokkan per baris: agen sama di kantor sama DAN tanggal transaksi sama persis.
// Komisi sama saja tidak dipakai: sewa/perpanjangan berulang wajar punya komisi sama tiap periode (keputusan HQ, Des 2026).
// Baris impor Master tanpa tanggal transaksi tidak pernah cocok. Co-broke satu kantor (L dan S, dua agen) dicocokkan per agen.

export type FileRowKey = { row: number; agent_id: string | null; tanggal: string | null; komisi: number };
export type SavedLine = {
  agent_id: string | null; tanggal_transaksi: string | null; komisi_gross: number | string;
  closing_code: string | null; invoice_number: string | null; source: string; year: number; month: number;
};
export type DupHit = { row: number; line: SavedLine; by: "tanggal" };

export function crossPeriodDuplicates(rows: FileRowKey[], saved: SavedLine[]): DupHit[] {
  const out: DupHit[] = [];
  for (const r of rows) {
    if (!r.agent_id || !r.tanggal) continue;
    for (const line of saved) {
      if (line.agent_id === r.agent_id && line.tanggal_transaksi === r.tanggal) out.push({ row: r.row, line, by: "tanggal" });
    }
  }
  return out;
}
