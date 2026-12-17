// Pertanyaan siap pakai Tanya AI (Rapor Kantor): [teks tombol, instruksi ke AI]. Dipakai tombol dan server action.
export const PRESETS = {
  turun: ["Kenapa GC turun?", "Kenapa GC kantor ini turun (atau naik) di bulan-bulan terakhir? Lihat GC, transaksi, dan agen closing per bulan, agen yang berhenti closing, serta jual/sewa. Beri dugaan penyebab yang perlu dicek."],
  area: ["Area mana yang belum digarap?", "Area (kecamatan) mana yang belum digarap kantor ini? Bandingkan sebaran kecamatan closing kantor ini dengan kantor lain di kota yang sama, lalu sebut dua atau tiga kecamatan yang layak dicoba."],
  sekota: ["Bandingkan dengan kantor sekota", "Bandingkan kantor ini dengan kantor REMAX lain di kota yang sama: GC, transaksi, agen aktif, GC per agen. Di mana kantor ini unggul dan tertinggal?"],
  kunjungan: ["Susun bahan kunjungan BD", "Susun bahan kunjungan BD: 1) kondisi singkat, 2) tiga hal yang perlu dibahas, 3) tiga pertanyaan untuk franchise owner, 4) satu saran per agen yang perlu perhatian."],
} as const satisfies Record<string, readonly [string, string]>;
export type Preset = keyof typeof PRESETS;
export const isPreset = (x: string): x is Preset => Object.hasOwn(PRESETS, x);
