// Filter kantor Laporan Bulanan: ?cab=A&cab=B… (maksimal MAX_CABS kantor). Murni, diuji.
export const MAX_CABS = 5;

// Nilai ?cab dari searchParams (string | string[]) → daftar unik, tanpa kosong, maksimal MAX_CABS.
export function parseCabs(v: string | string[] | null | undefined): string[] {
  const list = (Array.isArray(v) ? v : v ? [v] : []).map((s) => s.trim()).filter(Boolean);
  return [...new Set(list)].slice(0, MAX_CABS);
}

// Label kantor terpilih untuk judul/nama file: "A", "A + B", …
export const cabsLabel = (cabs: string[]) => cabs.join(" + ");
