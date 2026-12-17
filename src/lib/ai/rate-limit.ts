// Batas pemakaian Tanya AI per pengguna, supaya kuota 9router tidak habis karena klik berulang.
// shortcut: hitungan di memori per instance serverless (bisa reset atau terbagi antar instance); pindah ke tabel Supabase kalau pemakai banyak.
export const AI_LIMIT = 3;
export const AI_WINDOW_MS = 60_000;

const hits = new Map<string, number[]>();

// true = boleh lanjut (dan dicatat); false = sudah AI_LIMIT kali dalam AI_WINDOW_MS terakhir.
export function allowAi(key: string, now = Date.now(), store = hits): boolean {
  const recent = (store.get(key) ?? []).filter((t) => now - t < AI_WINDOW_MS);
  if (recent.length >= AI_LIMIT) {
    store.set(key, recent);
    return false;
  }
  store.set(key, [...recent, now]);
  return true;
}
