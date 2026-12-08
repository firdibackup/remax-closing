// Pencarian bebas di Laporan Bulanan: semua kata harus ada di salah satu kolom baris (urutan bebas, huruf besar/kecil
// tidak berpengaruh). Kolom: Office ID, office induk, kantor, Closing/Invoice ID, bayar, RES/COMM, Solo/Cobroke, P/S/R,
// L/S/LS, MA, alamat, kantor/MA cobroke, sumber, kategori (3,5% / 9%), tanggal, angka nilai & komisi. Murni, diuji.
import type { LineRow } from "@/lib/supabase/fetch-lines";

const SOURCE: Record<string, string> = { import: "impor master", genius: "genius", excel: "excel", manual: "manual" };
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
// Angka dicari dengan dan tanpa titik ribuan: "7500000" dan "7.500.000" sama-sama cocok.
const nums = (v: number | string | null | undefined) => {
  const x = Math.round(Number(v) || 0);
  return x ? `${x} ${x.toLocaleString("id-ID")}` : "";
};

export function lineHaystack(r: LineRow, kategori: "3.5" | "9"): string {
  return norm([
    r.offices?.office_code, r.offices?.induk_name, r.offices?.cabang_name, r.closing_code, r.invoice_number,
    r.bayar_via, r.res_comm, r.solo_cobroke, r.psr, r.lsl, r.ma_name, r.alamat, r.kantor_cobroke, r.ma_cobroke,
    SOURCE[r.source] ?? r.source, kategori === "9" ? "9% kategori 9" : "3,5% 3.5% kategori 3,5",
    r.tanggal_transaksi, nums(r.nilai_transaksi), nums(r.komisi_gross),
  ].filter(Boolean).join(" | "));
}

export const searchTokens = (q: string | null | undefined) => norm(q ?? "").split(" ").filter(Boolean).slice(0, 8);

export function matchesSearch(haystack: string, tokens: string[]): boolean {
  return tokens.every((t) => haystack.includes(t));
}
