// Laporan REMAX LLC "YTDStatUpload": CSV dari portal LLC (titik koma/desimal koma, atau koma/desimal titik), satu baris per associate × RES/COMM.
// Murni (tanpa I/O), diuji di ytd.test.ts. Aturan isi (dicocokkan dengan laporan Oktober 2026 yang diisi HQ):
//   COMMISSIONAMOUNT = Σ komisi_gross Jan s.d. bulan laporan, per tipe RES/COMM, hanya kantor (induk) yang tertulis di baris itu
//   LISTINGAMOUNT    = komisi baris L + ½ komisi baris LS;  SALEAMOUNT = komisi baris S + ½ komisi baris LS
//   LISTING / SALE   = jumlah baris sisi L / sisi S (LS dihitung di keduanya); RES: sewa (P/S/R = R) tidak dihitung, COMM: dihitung;
//                      Lainnya (Referral) tidak dihitung. Aturan sisi ada di lib/closing/sides.ts (dipakai juga Data Tahunan).

import { sidesOf } from "../closing/sides.ts";

export const STAT_COLUMNS = ["COMMISSIONAMOUNT", "LISTING", "LISTINGAMOUNT", "SALE", "SALEAMOUNT"] as const;
const REQUIRED = ["OFFICEID", "OFFICENAME", "ASSOCIATEID", "ASSOCIATENAME", "STATISTICSDATE", "STATISTICSTYPE", ...STAT_COLUMNS];

export type Sep = ";" | ",";
export type StatFile = { header: string[]; rows: string[][]; eol: string; bom: boolean; sep: Sep; year: number; month: number };
export type StatType = "RES" | "COMM";

// Satu baris CSV → sel. Mendukung sel berkutip ("Purnomo, SE Rony") dan kutip ganda di dalamnya ("").
function splitLine(line: string, sep: Sep): string[] {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur === "") quoted = true;
    else if (ch === sep) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
const quote = (v: string, sep: Sep) => (v.includes(sep) || v.includes('"') || /[\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

// File LLC bisa bertitik koma (format portal, desimal koma) atau berkoma (mis. setelah dibuka & disimpan di Excel
// berpengaturan Inggris, desimal titik). Pemisah dibaca dari baris judul dan dipakai lagi saat menulis.
export function parseStatCsv(text: string): StatFile | string {
  const bom = text.charCodeAt(0) === 0xfeff;
  const body = bom ? text.slice(1) : text;
  const eol = body.includes("\r\n") ? "\r\n" : "\n";
  const lines = body.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return "File kosong atau bukan CSV YTDStatUpload.";
  const sep: Sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const header = splitLine(lines[0], sep).map((h) => h.trim());
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) return `Kolom tidak ada di file: ${missing.join(", ")}. Pastikan file YTDStatUpload dari REMAX LLC (CSV, pemisah titik koma atau koma).`;
  const rows = lines.slice(1).map((l) => {
    const cells = splitLine(l, sep);
    while (cells.length < header.length) cells.push("");
    return cells;
  });
  const date = rows[0][header.indexOf("STATISTICSDATE")] ?? "";
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(date.trim());
  if (!m) return `Tanggal STATISTICSDATE "${date}" tidak terbaca (format YYYY-MM-DD).`;
  return { header, rows, eol, bom, sep, year: Number(m[1]), month: Number(m[2]) };
}

export function serializeStatCsv(f: StatFile): string {
  const line = (r: string[]) => r.map((v) => quote(v, f.sep)).join(f.sep);
  return (f.bom ? "﻿" : "") + [line(f.header), ...f.rows.map(line)].join(f.eol) + f.eol;
}

// Angka gaya file LLC: tanpa pemisah ribuan, maks. 2 angka di belakang koma. Desimal koma untuk file bertitik koma,
// desimal titik untuk file berkoma (supaya tidak bentrok dengan pemisah kolom).
export function llcNumber(v: number, sep: Sep = ";"): string {
  const r = Math.round(v * 100) / 100;
  return Number.isInteger(r) ? String(r) : sep === ";" ? String(r).replace(".", ",") : String(r);
}

// "REMAX Golden Star" ↔ induk "GOLDENSTAR", "REMAX Green House" ↔ "GREEN_HOUSE", "REMAX 360" ↔ "_360".
export const officeKey = (s: string) => s.toUpperCase().replace(/^\s*RE\/?MAX\s+/, "").replace(/[^A-Z0-9]/g, "");

// Nama jadi himpunan kata (urutan bebas, gelar/tanda baca dibuang): "Luhur Vincent" = "VINCENT LUHUR".
export const nameTokens = (s: string | null | undefined) => new Set((s ?? "").toUpperCase().replace(/[^A-Z]/g, " ").split(/\s+/).filter((t) => t.length > 1));

// Ejaan beda satu huruf dianggap sama untuk kata ≥ 5 huruf (WILIAM = WILLIAM, LINAWATY = LINAWATI).
function nearlySame(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
const has = (set: Set<string>, t: string) => set.has(t) || [...set].some((x) => nearlySame(x, t));

// Cocok otomatis kalau semua kata nama yang lebih pendek ada di nama yang lain (minimal 1 kata, dan 2 kata kalau
// salah satu nama ≥ 2 kata), dan hanya satu agen yang cocok. Selain itu dipilih manual.
export function nameMatches(a: Set<string>, b: Set<string>): boolean {
  if (!a.size || !b.size) return false;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  if (small.size === 1 && big.size > 1) return false;
  return [...small].every((t) => has(big, t));
}

// Kemiripan untuk mengurutkan pilihan manual (0..1): per kata, urutan bebas.
const bigrams = (x: string) => { const out = new Set<string>(); for (let i = 0; i < x.length - 1; i++) out.add(x.slice(i, i + 2)); return out; };
function wordSim(a: string, b: string): number {
  if (nearlySame(a, b)) return 1;
  const A = bigrams(a), B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const g of A) if (B.has(g)) n++;
  return (2 * n) / (A.size + B.size);
}
export function nameScore(a: string, b: string): number {
  const A = [...nameTokens(a)], B = [...nameTokens(b)];
  if (!A.length || !B.length) return 0;
  const side = (X: string[], Y: string[]) => X.reduce((s, x) => s + Math.max(...Y.map((y) => wordSim(x, y))), 0) / X.length;
  return (side(A, B) + side(B, A)) / 2;
}
// Saran agen master untuk satu associate yang belum cocok: urut nama paling mirip, sedikit diutamakan yang
// pernah di kantor yang sama / punya GC. Nama panggilan (sering satu kata) bobotnya lebih kecil; nama yang hanya beda
// spasi (WULANSARI = WULAN SARI) dianggap mirip. pick = dipilih otomatis hanya kalau sangat mirip, jelas unggul dari
// saran kedua, dan namanya ≥ 2 kata atau agennya pernah di kantor itu.
export const SUGGEST_MIN = 0.6, PICK_MIN = 0.85, PICK_GAP = 0.1, NICK_WEIGHT = 0.75;
export type SuggestCand = { id: string; names: (string | null | undefined)[]; nick?: string | null; sameOffice: boolean; gc: number };
const joined = (x: string) => { const t = [...nameTokens(x)]; return [t.join(""), [...t].reverse().join("")]; };
function suggestScore(n: string, target: string): number {
  const [j] = joined(target);
  return j.length >= 5 && joined(n).includes(j) ? Math.max(0.9, nameScore(n, target)) : nameScore(n, target);
}
export function suggestAgents(name: string, cands: SuggestCand[], limit = 5): { ids: string[]; pick: string | null } {
  const scored = cands
    .map((c) => {
      const full = Math.max(0, ...c.names.filter((n): n is string => !!n).map((n) => suggestScore(n, name)));
      const s = Math.max(full, c.nick ? suggestScore(c.nick, name) * NICK_WEIGHT : 0);
      return { id: c.id, s, sameOffice: c.sameOffice, rank: s + (c.sameOffice ? 0.1 : 0) + (c.gc > 0 ? 0.05 : 0) };
    })
    .filter((x) => x.s >= SUGGEST_MIN)
    .sort((x, y) => y.rank - x.rank || y.s - x.s);
  const [top, second] = scored;
  const sure = top && top.s >= PICK_MIN && (!second || top.rank - second.rank >= PICK_GAP) && (nameTokens(name).size >= 2 || top.sameOffice);
  return { ids: scored.slice(0, limit).map((x) => x.id), pick: sure ? top.id : null };
}
export type LineLite = { agent_id: string | null; induk: string; month: number; komisi_gross: number | string; res_comm: string | null; lsl: string | null; psr: string | null; solo_cobroke?: string | null };
export type Stat = { commission: number; listing: number; listingAmount: number; sale: number; saleAmount: number };
const empty = (): Stat => ({ commission: 0, listing: 0, listingAmount: 0, sale: 0, saleAmount: 0 });

export const typeOf = (resComm: string | null): StatType | null => {
  const u = (resComm ?? "").trim().toUpperCase();
  return u.startsWith("RES") ? "RES" : u.startsWith("COM") ? "COMM" : null;
};
export const statKey = (induk: string, agentId: string, type: StatType) => `${officeKey(induk)}|${agentId}|${type}`;

// YTD s.d. bulan `month` (baris tahun laporan saja).
export function computeStats(lines: LineLite[], month: number): Map<string, Stat> {
  const out = new Map<string, Stat>();
  for (const l of lines) {
    const type = typeOf(l.res_comm);
    if (!l.agent_id || !type || l.month > month) continue;
    const k = statKey(l.induk, l.agent_id, type);
    const s = out.get(k) ?? empty();
    // Sama dengan kolom oranye Data Tahunan (Unit/Komisi Listing & Selling), jadi LLC = jumlah kolom itu.
    const x = sidesOf({ ...l, solo_cobroke: l.solo_cobroke ?? null });
    s.commission += Number(l.komisi_gross) || 0;
    s.listing += x.unitListing; s.listingAmount += x.komisiListing;
    s.sale += x.unitSelling; s.saleAmount += x.komisiSelling;
    out.set(k, s);
  }
  return out;
}

// Sel angka gaya LLC → number untuk .xlsx ("17479729,5" / "17479729.5" → 17479729.5); kosong → null.
export const llcValue = (v: string): number | null => (v.trim() === "" ? null : Number(v.replace(",", ".")));

// Kolom statistik satu baris: kosong kalau tidak ada GC (seperti file asli), angka kalau ada.
export function statCells(s: Stat | undefined, sep: Sep = ";"): string[] {
  if (!s || Math.abs(s.commission) < 0.005) return ["", "", "", "", ""];
  return [llcNumber(s.commission, sep), String(s.listing), llcNumber(s.listingAmount, sep), String(s.sale), llcNumber(s.saleAmount, sep)];
}
