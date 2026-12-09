// Ingat pilihan filter (dropdown/tab) per halaman di cookie, supaya membuka menu lagi langsung ke pilihan terakhir.
// Tahun & bulan dipakai bersama: pilih November di Laporan → Rekon, Data, Top MA, dst. ikut November.
// Dipakai proxy.ts: URL tanpa query → dialihkan ke pilihan terakhir; URL dengan query → disimpan. Murni, diuji.
// Halaman input (Input Closing / Upload Excel) sengaja tidak diingat: periode bawaannya periode terbuka, supaya
// data tidak masuk ke periode lama.

export const REMEMBER: Record<string, string[]> = {
  "/": ["tahun", "bulan"],
  "/laporan": ["tahun", "bulan", "kat", "cab"],
  "/rekon": ["tahun", "bulan", "show"],
  "/data": ["tahun", "bulan", "ind", "src", "sort", "dir", "sisi"],
  "/gc": ["tahun"],
  "/top-ma": ["tahun", "bulan", "ind", "role"],
  "/top-office": ["tahun", "bulan"],
  "/master": ["tab", "st", "role", "ast", "cab"],
  "/verifikasi": ["tahun"],
};
const SHARED = ["tahun", "bulan"];
const SHARED_COOKIE = "flt_periode";
const IGNORE = new Set(["_rsc"]);
const MAX_LEN = 600;
export const REMEMBER_MAX_AGE = 30 * 86400;

const pageCookie = (path: string) => `flt_${path === "/" ? "beranda" : path.slice(1).replace(/[^a-z0-9]/gi, "_")}`;
const pick = (src: URLSearchParams, keys: string[]) => {
  const out = new URLSearchParams();
  // getAll: filter yang bisa berisi beberapa nilai (mis. ?cab=A&cab=B di Laporan) ikut diingat semua.
  for (const k of keys) for (const v of src.getAll(k)) if (v !== "") out.append(k, v);
  return out;
};

export type RememberResult = { redirect?: string; set?: [string, string][] };

export function rememberFilters(path: string, search: URLSearchParams, cookie: (name: string) => string | undefined): RememberResult {
  const keys = REMEMBER[path];
  if (!keys) return {};
  const given = [...search.keys()].filter((k) => !IGNORE.has(k));
  if (given.length) {
    // Simpan: filter halaman (tanpa tahun/bulan) dan tahun/bulan bersama.
    const own = pick(search, keys.filter((k) => !SHARED.includes(k))).toString();
    const set: [string, string][] = [[pageCookie(path), own.slice(0, MAX_LEN)]];
    if (search.get("tahun")) {
      const shared = new URLSearchParams(cookie(SHARED_COOKIE) ?? "");
      shared.set("tahun", search.get("tahun")!);
      if (search.get("bulan")) shared.set("bulan", search.get("bulan")!);
      set.push([SHARED_COOKIE, pick(shared, SHARED).toString()]);
    }
    return { set };
  }
  // Tanpa query: pakai pilihan terakhir halaman ini + tahun/bulan bersama yang didukung halaman ini.
  const q = new URLSearchParams(cookie(pageCookie(path)) ?? "");
  const shared = new URLSearchParams(cookie(SHARED_COOKIE) ?? "");
  for (const k of SHARED) if (keys.includes(k) && shared.get(k)) q.set(k, shared.get(k)!);
  const out = pick(q, keys).toString();
  return out ? { redirect: `${path}?${out}` } : {};
}
