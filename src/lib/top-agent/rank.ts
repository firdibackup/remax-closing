// Top Agent publik (/top-agent): peringkat nasional per bulan dan riwayat posisinya. Murni (tanpa I/O), diuji di rank.test.ts.
// Hasilnya dikirim ke halaman tanpa login: posisi, nama, kantor, riwayat, nama di laporan, Agent ID. GC dan role tidak ikut.

import { rankMa, type RekapLine } from "../closing/rekap.ts";

export const TOP_LIMIT = 100;
export const HISTORY_MONTHS = 12;
const MIN_STREAK = 2;
const TIERS = [5, 10, TOP_LIMIT];

// reported = nama MA yang tertulis di laporan bulan itu (bisa lebih dari satu ejaan, huruf besar), untuk crosscheck.
export type Ranked = { key: string; agentId: string | null; ma: string; reported: string[]; induk: string };
// list null = bulan itu belum terkunci / tidak ada periodenya (jeda di grafik).
export type MonthRank = { year: number; month: number; list: Ranked[] | null };

export const monthId = (m: { year: number; month: number }) => `${m.year}-${String(m.month).padStart(2, "0")}`;

// 100 besar satu bulan: GC agen dijumlah dari semua kantor; kantor yang tampil = kantor dengan GC terbesar bulan itu.
// GC sama persis → closing lebih banyak dulu, lalu urut nama, supaya urutannya selalu tetap.
export function rankMonth(rows: RekapLine[], year: number, month: number): Ranked[] {
  const inMonth = rows.filter((x) => x.periods?.year === year && x.periods.month === month);
  const by = new Map<string, Omit<Ranked, "reported"> & { gc: number; count: number }>();
  for (const r of rankMa(inMonth, { month })) {
    const key = r.key.slice(r.induk.length + 1);
    const cur = by.get(key); // rankMa urut GC terbesar, jadi baris pertama = kantor utama
    by.set(key, cur ? { ...cur, gc: cur.gc + r.gc, count: cur.count + r.count } : { key, agentId: r.agentId, ma: r.ma, induk: r.induk, gc: r.gc, count: r.count });
  }
  return [...by.values()]
    .sort((a, b) => b.gc - a.gc || b.count - a.count || a.ma.localeCompare(b.ma) || a.key.localeCompare(b.key))
    .slice(0, TOP_LIMIT)
    .map(({ key, agentId, ma, induk }) => ({ key, agentId, ma, reported: reportedNames(agentId ? inMonth.filter((r) => r.agent_id === agentId).map((r) => r.ma_name) : [ma]), induk }));
}

// Ejaan yang hanya beda huruf besar/kecil atau spasi dihitung satu.
const reportedNames = (names: (string | null)[]) => [...new Set(names.map((n) => (n ?? "").trim().replace(/\s+/g, " ").toUpperCase()).filter(Boolean))];

// Deret bulan kalender tanpa lompatan dari bulan terkunci pertama sampai terakhir.
export function buildMonths(rows: RekapLine[], locked: { year: number; month: number }[]): MonthRank[] {
  if (!locked.length) return [];
  const idx = locked.map((p) => p.year * 12 + p.month - 1);
  const have = new Set(idx);
  const out: MonthRank[] = [];
  for (let i = Math.min(...idx); i <= Math.max(...idx); i++) {
    const year = Math.floor(i / 12), month = (i % 12) + 1;
    const list = have.has(i) ? rankMonth(rows, year, month) : [];
    out.push({ year, month, list: list.length ? list : null });
  }
  return out;
}

export type Change = { kind: "naik" | "turun" | "tetap" | "baru" | "kembali" | "tanpa"; n: number };

// Dibandingkan dengan bulan kalender sebelumnya. "baru" = pertama kali masuk 100 besar, "kembali" = pernah masuk lalu sempat keluar,
// "tanpa" = bulan sebelumnya tidak punya data terkunci, jadi tidak bisa dibandingkan.
export function changeOf(ranks: (number | null)[], prevHasData: boolean): Change {
  const now = ranks.at(-1)!, prev = ranks.at(-2) ?? null;
  if (!prevHasData) return { kind: "tanpa", n: 0 };
  if (prev === null) return { kind: ranks.slice(0, -1).some((r) => r !== null) ? "kembali" : "baru", n: 0 };
  return now === prev ? { kind: "tetap", n: 0 } : { kind: now < prev ? "naik" : "turun", n: Math.abs(prev - now) };
}

// Streak = bulan berturut-turut sampai bulan ini. Posisi yang sama persis didahulukan, lalu tier terkecil (Top 5, Top 10, Top 100).
export function streakOf(ranks: (number | null)[]): { months: number; label: string; tier: number } | null {
  const now = ranks.at(-1);
  if (!now) return null;
  const run = (ok: (r: number) => boolean) => {
    let n = 0;
    for (let i = ranks.length - 1; i >= 0 && ranks[i] !== null && ok(ranks[i]!); i--) n++;
    return n;
  };
  const same = run((r) => r === now);
  if (same >= MIN_STREAK) return { months: same, label: `${same} bulan di #${now}`, tier: now };
  for (const t of TIERS) {
    const n = now <= t ? run((r) => r <= t) : 0;
    if (n >= MIN_STREAK) return { months: n, label: `${n} bulan di Top ${t}`, tier: t };
  }
  return null;
}

export type Entry = { rank: number; ma: string; reported: string[]; induk: string; agentId: string | null; change: Change; streak: ReturnType<typeof streakOf>; history: (number | null)[] };

// Isi satu bulan. history sejajar dengan historyMonths() (maks. 12 bulan sampai bulan itu); null = di luar 100 besar / tidak ada data.
export function buildEntries(months: MonthRank[], at: number): Entry[] {
  const maps = months.slice(0, at + 1).map((m) => new Map((m.list ?? []).map((r, i) => [r.key, i + 1])));
  return (months[at]?.list ?? []).map((r, i) => {
    const ranks = maps.map((m) => m.get(r.key) ?? null);
    return { rank: i + 1, ma: r.ma, reported: r.reported, induk: r.induk, agentId: r.agentId, change: changeOf(ranks, !!months[at - 1]?.list), streak: streakOf(ranks), history: ranks.slice(-HISTORY_MONTHS) };
  });
}

export const historyMonths = (months: MonthRank[], at: number) => months.slice(Math.max(0, at + 1 - HISTORY_MONTHS), at + 1).map(({ year, month }) => ({ year, month }));
