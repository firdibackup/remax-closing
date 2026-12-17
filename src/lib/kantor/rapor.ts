// Rapor Kantor (halaman /kantor/<id>): angka per kantor cabang, daftar agen, komposisi, perbandingan antar kantor, dan
// wilayah (kota di master kantor). Murni (tanpa I/O), diuji di rapor.test.ts. Semua angka "tahun ini" = Januari s.d. bulan laporan.

export type RLine = {
  cabang_id: string;
  agent_id: string | null;
  ma_name: string | null;
  komisi_gross: number | string;
  psr: string | null;
  res_comm: string | null;
  solo_cobroke: string | null;
  periods: { month: number } | null;
};
export type ROffice = { id: string; cabang_name: string; induk_name: string; kota: string | null };
export type RAgent = { id: string; name: string; employee_code: string; status: string };
export type RAssign = { agent_id: string; office_id: string; start_date: string };

const MONTHS = 12;
const RECENT_MONTHS = 3; // "closing 3 bulan ini" = bulan laporan dan 2 bulan sebelumnya
const gcOf = (l: RLine) => Number(l.komisi_gross) || 0;
const up = (s: string | null) => (s ?? "").trim().toUpperCase();
const ytd = (lines: RLine[], month: number) => lines.filter((l) => !!l.periods?.month && l.periods.month <= month);

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function monthly(lines: RLine[]): { gc: number[]; count: number[]; agents: number[] } {
  const gc = Array<number>(MONTHS).fill(0), count = Array<number>(MONTHS).fill(0);
  const who = Array.from({ length: MONTHS }, () => new Set<string>());
  for (const l of lines) {
    const m = l.periods?.month;
    if (!m) continue;
    gc[m - 1] += gcOf(l);
    count[m - 1] += 1;
    who[m - 1].add(l.agent_id ?? `nama:${up(l.ma_name)}`);
  }
  return { gc, count, agents: who.map((s) => s.size) };
}

// Agen aktif per kantor: penempatan terakhir agen berstatus aktif.
export function activeByOffice(agents: RAgent[], assigns: RAssign[]): Map<string, RAgent[]> {
  const last = new Map<string, RAssign>();
  for (const a of assigns) {
    const cur = last.get(a.agent_id);
    if (!cur || a.start_date >= cur.start_date) last.set(a.agent_id, a);
  }
  const out = new Map<string, RAgent[]>();
  for (const ag of agents) {
    const at = last.get(ag.id)?.office_id;
    if (!at || !/aktif/i.test(ag.status)) continue;
    out.set(at, [...(out.get(at) ?? []), ag]);
  }
  return out;
}

export type AgentState = "bulan_ini" | "baru_baru_ini" | "lama" | "belum";
export type AgentLine = { key: string; agentId: string | null; name: string; code: string | null; count: number; gc: number; share: number; avg: number; last: number | null; state: AgentState };

// Satu baris per agen: yang punya closing tahun ini (dikenali lewat agent_id, atau nama bila tanpa ID) + agen aktif yang belum closing.
export function agentLines(officeLines: RLine[], month: number, active: RAgent[], byId: Map<string, RAgent>): AgentLine[] {
  const rows = ytd(officeLines, month);
  const total = rows.reduce((a, l) => a + gcOf(l), 0);
  const by = new Map<string, { agentId: string | null; ma: string; count: number; gc: number; last: number }>();
  for (const l of rows) {
    const key = l.agent_id ?? `nama:${up(l.ma_name)}`;
    const cur = by.get(key) ?? { agentId: l.agent_id, ma: (l.ma_name ?? "").trim() || "-", count: 0, gc: 0, last: 0 };
    by.set(key, { ...cur, count: cur.count + 1, gc: cur.gc + gcOf(l), last: Math.max(cur.last, l.periods!.month) });
  }
  const state = (last: number): AgentState => (last === month ? "bulan_ini" : last > month - RECENT_MONTHS ? "baru_baru_ini" : "lama");
  const list: AgentLine[] = [...by].map(([key, x]) => {
    const ag = x.agentId ? byId.get(x.agentId) : undefined;
    return { key, agentId: x.agentId, name: ag?.name ?? x.ma, code: ag?.employee_code ?? null, count: x.count, gc: x.gc, share: total ? x.gc / total : 0, avg: x.gc / x.count, last: x.last, state: state(x.last) };
  });
  for (const ag of active) {
    if (by.has(ag.id)) continue;
    list.push({ key: ag.id, agentId: ag.id, name: ag.name, code: ag.employee_code, count: 0, gc: 0, share: 0, avg: 0, last: null, state: "belum" });
  }
  return list.sort((a, b) => b.gc - a.gc || b.count - a.count || a.name.localeCompare(b.name));
}

export type Split = { label: string; count: number; gc: number }[];

// Komposisi: jual/sewa (P/S/R: R = sewa), residensial/komersial, solo/cobroke. Kosong = "Tidak diisi".
export function composition(lines: RLine[]): { jualSewa: Split; resComm: Split; soloCobroke: Split } {
  const split = (pick: (l: RLine) => string): Split => {
    const by = new Map<string, { count: number; gc: number }>();
    for (const l of lines) {
      const k = pick(l);
      const cur = by.get(k) ?? { count: 0, gc: 0 };
      by.set(k, { count: cur.count + 1, gc: cur.gc + gcOf(l) });
    }
    return [...by].map(([label, x]) => ({ label, ...x })).sort((a, b) => b.count - a.count);
  };
  return {
    jualSewa: split((l) => (up(l.psr) === "R" ? "Sewa" : ["P", "S"].includes(up(l.psr)) ? "Jual" : "Tidak diisi")),
    resComm: split((l) => (up(l.res_comm).startsWith("RES") ? "Residensial" : up(l.res_comm).startsWith("COMM") ? "Komersial" : "Tidak diisi")),
    soloCobroke: split((l) => (up(l.solo_cobroke).startsWith("SOLO") ? "Solo" : up(l.solo_cobroke).startsWith("COBROKE") ? "Cobroke" : "Lainnya")),
  };
}

export type OfficeSum = { id: string; name: string; kota: string | null; gc: number; monthGc: number; count: number; active: number; avgTx: number; topShare: number; top2Share: number; productive: number };

// Ringkasan semua kantor (tahun ini s.d. bulan laporan), untuk peringkat, nilai tengah, dan wilayah.
export function officeSums(lines: RLine[], offices: ROffice[], month: number, active: Map<string, RAgent[]>): OfficeSum[] {
  const byOffice = new Map<string, RLine[]>();
  for (const l of ytd(lines, month)) byOffice.set(l.cabang_id, [...(byOffice.get(l.cabang_id) ?? []), l]);
  return offices.map((o) => {
    const ls = byOffice.get(o.id) ?? [];
    const gc = ls.reduce((a, l) => a + gcOf(l), 0);
    const per = new Map<string, number>();
    for (const l of ls) { const k = l.agent_id ?? `nama:${up(l.ma_name)}`; per.set(k, (per.get(k) ?? 0) + gcOf(l)); }
    const tops = [...per.values()].sort((a, b) => b - a);
    const m = monthly(ls);
    const withData = m.count.slice(0, month).filter((c) => c > 0).length;
    return {
      id: o.id, name: o.cabang_name, kota: o.kota, gc, count: ls.length, active: active.get(o.id)?.length ?? 0,
      monthGc: m.gc[month - 1], avgTx: ls.length ? gc / ls.length : 0,
      topShare: gc ? (tops[0] ?? 0) / gc : 0, top2Share: gc ? ((tops[0] ?? 0) + (tops[1] ?? 0)) / gc : 0,
      productive: withData ? m.agents.slice(0, month).reduce((a, b) => a + b, 0) / withData : 0,
    };
  });
}

// Peringkat 1 = GC tahun ini terbesar. Kantor tanpa GC tidak diberi peringkat (null).
export function rankOf(sums: OfficeSum[], id: string): { rank: number | null; of: number } {
  const ranked = sums.filter((s) => s.gc > 0).sort((a, b) => b.gc - a.gc || a.name.localeCompare(b.name));
  const i = ranked.findIndex((s) => s.id === id);
  return { rank: i >= 0 ? i + 1 : null, of: ranked.length };
}

export type KotaSum = { kota: string; offices: number; gc: number; count: number; active: number; perAgent: number; share: number };

// Wilayah: kantor dikelompokkan per kota master. Kantor tanpa kota dikumpulkan di "Kota belum diisi".
export const NO_KOTA = "Kota belum diisi";
export function kotaSums(sums: OfficeSum[]): KotaSum[] {
  const total = sums.reduce((a, s) => a + s.gc, 0);
  const by = new Map<string, KotaSum>();
  for (const s of sums) {
    const kota = s.kota?.trim() || NO_KOTA;
    const cur = by.get(kota) ?? { kota, offices: 0, gc: 0, count: 0, active: 0, perAgent: 0, share: 0 };
    by.set(kota, { ...cur, offices: cur.offices + 1, gc: cur.gc + s.gc, count: cur.count + s.count, active: cur.active + s.active });
  }
  return [...by.values()]
    .map((k) => ({ ...k, perAgent: k.active ? k.gc / k.active : 0, share: total ? k.gc / total : 0 }))
    .sort((a, b) => b.gc - a.gc || a.kota.localeCompare(b.kota));
}
