// Nama MA di file Excel kantor ("Devi") → agen master. Dipakai Upload Excel.
// Aturan satelit: agen boleh lapor closing lewat satelit mana pun dalam induk yang sama (PREMIER_HI, PREMIER_JGC,
// PREMIER_JGC (CV MPP), PREMIER_JGC (PT MPP), PREMIER_PIK); closing tercatat di satelit yang melapor.

export type MatchAgent = { id: string; name: string; full_name: string | null; sheet_name: string | null; aliases: string[] | null };

export const normName = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Kunci kuat: nama lengkap, nama laporan, alias, nama lengkap tanpa kata ganda ("LINAWATY LINAWATY").
// Kunci lemah: nama panggilan (mis. tiga agen berpanggilan DEVI).
// Kalau beberapa agen cocok, urutan pemilih: kantor ini → satu induk → kunci kuat (di mana saja/kantor ini/satu induk).
// Tetap ganda = tidak dikenal (admin memilih).
export function agentMatcher<T extends MatchAgent>(agents: T[], scope: { office: Set<string>; group: Set<string> }): (name: string) => T | null {
  const strong = new Map<string, T[]>(), all = new Map<string, T[]>();
  const add = (m: Map<string, T[]>, k: string, a: T) => { if (k && !(m.get(k) ?? []).includes(a)) m.set(k, [...(m.get(k) ?? []), a]); };
  for (const a of agents) {
    const keys = [a.full_name, a.sheet_name, ...(a.aliases ?? [])].map(normName);
    if (a.full_name) keys.push(normName([...new Set(a.full_name.trim().toUpperCase().split(/\s+/))].join(" ")));
    for (const k of keys) { add(strong, k, a); add(all, k, a); }
    add(all, normName(a.name), a);
  }
  return (name) => {
    const k = normName(name);
    const hits = all.get(k) ?? [], firm = strong.get(k) ?? [];
    const inOffice = (xs: T[]) => xs.filter((a) => scope.office.has(a.id));
    const inGroup = (xs: T[]) => xs.filter((a) => scope.group.has(a.id));
    for (const xs of [hits, inOffice(hits), inGroup(hits), firm, inOffice(firm), inGroup(firm)]) if (xs.length === 1) return xs[0];
    return null;
  };
}
