// Urutan kolom Data Tahunan (?sort=<kolom>&dir=asc|desc). Dipakai halaman dan ekspor, jadi file .xlsx = urutan di layar.
// Murni, diuji di data-sort.test.ts. Nilai kosong selalu di bawah, naik maupun turun.
import type { LineRow } from "@/lib/supabase/fetch-lines";

type Val = string | number | null;
export type SortDir = "asc" | "desc";
type Col = { key: string; label: string; num?: boolean; get: (r: LineRow) => Val };

const num = (v: number | string | null | undefined): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const txt = (v: string | null | undefined): string | null => (v ?? "").trim() || null;

// Sesuai urutan kolom tabel di halaman (dua kolom "PPN": ppn_royalti lalu ppn_ssdf).
export const DATA_COLUMNS: Col[] = [
  { key: "month", label: "Month", get: (r) => r.periods?.month ?? null },
  { key: "office", label: "Office", get: (r) => txt(r.offices?.induk_name) },
  { key: "remax", label: "REMAX", get: (r) => txt(r.offices?.cabang_name) },
  { key: "closing", label: "Closing ID", get: (r) => txt(r.closing_code) },
  { key: "invoice", label: "Invoice ID", get: (r) => txt(r.invoice_number) },
  { key: "bayar", label: "Bayar Via", get: (r) => txt(r.bayar_via) },
  { key: "plafond", label: "Plafond", num: true, get: (r) => num(r.plafond_kpr) },
  { key: "rescomm", label: "COMM/RES", get: (r) => txt(r.res_comm) },
  { key: "solo", label: "Solo/Cobroke", get: (r) => txt(r.solo_cobroke) },
  { key: "psr", label: "P/S/R", get: (r) => txt(r.psr) },
  { key: "lsl", label: "L/S/LS", get: (r) => txt(r.lsl) },
  { key: "ma", label: "MA", get: (r) => txt(r.ma_name) },
  { key: "transaksi", label: "Transaksi", num: true, get: (r) => num(r.nilai_transaksi) },
  { key: "komisi", label: "Total Komisi", num: true, get: (r) => num(r.komisi_gross) },
  { key: "royalti", label: "Royalti", num: true, get: (r) => num(r.royalti) },
  { key: "ppn_royalti", label: "PPN", num: true, get: (r) => num(r.ppn_royalti) },
  { key: "ssdf", label: "SSDF", num: true, get: (r) => num(r.ssdf) },
  { key: "ppn_ssdf", label: "PPN", num: true, get: (r) => num(r.ppn_ssdf) },
  { key: "pph_royalti", label: "PPh Royalti", num: true, get: (r) => num(r.pph_royalti) },
  { key: "pph_ssdf", label: "PPh SSDF", num: true, get: (r) => num(r.pph_ssdf) },
  { key: "ke_rmi", label: "ke RMI", num: true, get: (r) => num(r.ke_rmi) },
  { key: "net", label: "Net Komisi", num: true, get: (r) => num(r.net_komisi) },
  { key: "alamat", label: "Alamat", get: (r) => txt(r.alamat) },
  { key: "kantor_cobroke", label: "Kantor Cobroke", get: (r) => txt(r.kantor_cobroke) },
  { key: "ma_cobroke", label: "MA Cobroke", get: (r) => txt(r.ma_cobroke) },
  { key: "sumber", label: "Sumber", get: (r) => txt(r.source) },
];

const BY_KEY = new Map(DATA_COLUMNS.map((c) => [c.key, c]));
export const parseSort = (sort?: string | null, dir?: string | null): { sort: string; dir: SortDir } | null =>
  sort && BY_KEY.has(sort) ? { sort, dir: dir === "desc" ? "desc" : "asc" } : null;

const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });

// Urut stabil: baris dengan nilai sama tetap di urutan awal.
export function sortDataRows<T extends LineRow>(rows: T[], s: { sort: string; dir: SortDir } | null): T[] {
  const col = s && BY_KEY.get(s.sort);
  if (!col) return rows;
  const sign = s.dir === "desc" ? -1 : 1;
  const keyed = rows.map((r) => [col.get(r), r] as const);
  keyed.sort(([a], [b]) => {
    if (a === null || (typeof a === "number" && Number.isNaN(a))) return b === null ? 0 : 1;
    if (b === null || (typeof b === "number" && Number.isNaN(b))) return -1;
    return sign * (typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b)));
  });
  return keyed.map(([, r]) => r);
}
