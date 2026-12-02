// Unit & komisi sisi Listing / Selling per baris (kolom oranye sheet "2026", aturan sheet "Tabel LLC"). Murni, diuji di sides.test.ts.
// Dipakai Data Tahunan (tabel & ekspor) dan Laporan REMAX LLC, supaya angkanya sama.
//   Komisi: LS dibagi dua; L/2L penuh ke Listing; S/2S penuh ke Selling (rumus K & M sheet 2026).
//   Unit  : 1 untuk sisi yang dipegang, kecuali RES sewa (P/S/R = R) dan Lainnya (Referral) → 0. COMM sewa tetap 1.

export type SideInput = { res_comm: string | null; psr: string | null; lsl: string | null; solo_cobroke: string | null; komisi_gross: number | string | null };
export type Sides = { unitListing: number; komisiListing: number; unitSelling: number; komisiSelling: number };

const up = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

export function sidesOf(r: SideInput): Sides {
  const lsl = up(r.lsl);
  const gross = Number(r.komisi_gross) || 0;
  const hasL = lsl === "LS" || lsl === "L" || lsl === "2L";
  const hasS = lsl === "LS" || lsl === "S" || lsl === "2S";
  const share = lsl === "LS" ? gross / 2 : gross;
  const solo = up(r.solo_cobroke);
  const counted = !(up(r.res_comm).startsWith("RES") && up(r.psr) === "R") && !solo.startsWith("LAINNYA") && !solo.includes("REF");
  return {
    unitListing: hasL && counted ? 1 : 0,
    komisiListing: hasL ? share : 0,
    unitSelling: hasS && counted ? 1 : 0,
    komisiSelling: hasS ? share : 0,
  };
}
