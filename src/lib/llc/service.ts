import "server-only";

import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { fetchActiveLines } from "@/lib/supabase/fetch-lines";
import { computeStats, nameMatches, nameScore, nameTokens, officeKey, parseStatCsv, serializeStatCsv, STAT_COLUMNS, statCells, statKey, type StatType } from "@/lib/llc/ytd";

// Isi laporan REMAX LLC (YTDStatUpload) dari data closing. Pencocokan kantor & agen yang dipilih manual disimpan
// sementara sebagai JSON di Storage (bucket privat llc-reporting, mapping.json), tanpa tabel baru. File yang di-upload
// juga disimpan di sana (uploads/YYYY-MM.json) supaya bisa dibuka lagi. Bucket foto ma-photos
// hanya menerima gambar, jadi pakai bucket sendiri; dibuat otomatis saat pertama menyimpan.

const BUCKET = "llc-reporting";
const MAP_PATH = "mapping.json";
const NONE = "none"; // agen memang tidak ada di file LLC
const SUGGEST_MIN = 0.7;
const SUGGEST_GAP = 0.1;

// offices: OFFICEID file → induk; agents: agent_id → ASSOCIATEID (atau "none").
export type LlcMapping = { offices: Record<string, string>; agents: Record<string, string> };

const storage = () => supabaseClosingAdmin().storage.from(BUCKET);

export async function loadMapping(): Promise<LlcMapping> {
  const { data, error } = await storage().download(MAP_PATH);
  if (error || !data) return { offices: {}, agents: {} }; // belum pernah disimpan
  try {
    const j = JSON.parse(await data.text()) as Partial<LlcMapping>;
    return { offices: j.offices ?? {}, agents: j.agents ?? {} };
  } catch {
    return { offices: {}, agents: {} };
  }
}

// Tulis JSON ke bucket; bucket dibuat otomatis kalau belum ada.
async function putJson(path: string, value: unknown, what: string): Promise<void> {
  const upload = () => storage().upload(path, new Blob([JSON.stringify(value)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  let { error } = await upload();
  if (error && /bucket not found/i.test(error.message)) {
    const made = await supabaseClosingAdmin().storage.createBucket(BUCKET, { public: false, allowedMimeTypes: ["application/json"], fileSizeLimit: 1024 * 1024 });
    if (made.error && !/already exists/i.test(made.error.message)) throw new Error(`Gagal membuat penyimpanan LLC: ${made.error.message}`);
    ({ error } = await upload());
  }
  if (error) throw new Error(`Gagal simpan ${what}: ${error.message}`);
}

export async function saveMapping(patch: LlcMapping): Promise<void> {
  const cur = await loadMapping();
  const next: LlcMapping = { offices: { ...cur.offices, ...patch.offices }, agents: { ...cur.agents, ...patch.agents } };
  for (const m of [next.offices, next.agents]) for (const k of Object.keys(m)) if (m[k] === "") delete m[k];
  await putJson(MAP_PATH, next, "pencocokan LLC");
}

// --- Upload tersimpan: file YTDStatUpload asli per periode (uploads/YYYY-MM.json), upload baru di periode sama menggantikan.
// Disimpan teks aslinya, jadi "Buka" mengisi ulang dengan data closing terbaru.
const UPLOAD_DIR = "uploads";
const KEY_RX = /^\d{4}-\d{2}$/;
const MAX_LIST = 24;
export type LlcSaved = { key: string; year: number; month: number; fileName: string; savedAt: string; filled: number; rows: number };
type SavedFile = LlcSaved & { text: string };

export const isSavedKey = (k: string) => KEY_RX.test(k);

export async function saveLlcUpload(text: string, fileName: string, r: { year: number; month: number; filled: number; rows: number }): Promise<void> {
  const key = `${r.year}-${String(r.month).padStart(2, "0")}`;
  const body: SavedFile = { key, year: r.year, month: r.month, fileName, savedAt: new Date().toISOString(), filled: r.filled, rows: r.rows, text };
  await putJson(`${UPLOAD_DIR}/${key}.json`, body, "upload LLC");
}

export async function loadLlcUpload(key: string): Promise<SavedFile | null> {
  if (!isSavedKey(key)) return null;
  const { data, error } = await storage().download(`${UPLOAD_DIR}/${key}.json`);
  if (error || !data) return null;
  try { return JSON.parse(await data.text()) as SavedFile; } catch { return null; }
}

export async function listLlcUploads(): Promise<LlcSaved[]> {
  const { data, error } = await storage().list(UPLOAD_DIR, { limit: 100 });
  if (error) return []; // bucket belum ada → belum ada upload
  const keys = (data ?? []).map((f) => f.name.replace(/\.json$/, "")).filter(isSavedKey).sort().reverse().slice(0, MAX_LIST);
  const files = await Promise.all(keys.map(loadLlcUpload));
  return files.flatMap((f) => (f ? [{ key: f.key, year: f.year, month: f.month, fileName: f.fileName, savedAt: f.savedAt, filled: f.filled, rows: f.rows }] : []));
}

export async function deleteLlcUpload(key: string): Promise<boolean> {
  if (!isSavedKey(key)) return false;
  const { data, error } = await storage().remove([`${UPLOAD_DIR}/${key}.json`]);
  if (error) throw new Error(`Gagal hapus upload LLC: ${error.message}`);
  return !!data?.length;
}
export type Choice = { id: string; label: string; score: number };
export type NeedAgent = { agentId: string; name: string; induk: string; gc: number; officeId: string; options: Choice[]; suggested: string | null };
export type NeedOffice = { officeId: string; name: string; options: string[] };
export type PreviewRow = { office: string; associate: string; agent: string; type: StatType; cells: string[]; inactive: boolean };
export type LlcResult = {
  ok: boolean; message: string;
  year?: number; month?: number; rows?: number; associates?: number;
  filled?: PreviewRow[]; csv?: string; fileName?: string;
  needOffices?: NeedOffice[]; needAgents?: NeedAgent[];
  missingInduk?: { induk: string; gc: number }[]; inactiveWithGc?: string[]; otherOffice?: { name: string; induk: string; fileOffice: string; gc: number }[];
  totals?: { file: number; system: number };
  savedKey?: string; // periode file di "Upload tersimpan" (uploads/<key>.json)
} | null;

type Agent = { id: string; name: string; full_name: string | null; sheet_name: string | null; aliases: string[] | null };

export async function fillLlc(text: string, fileName: string): Promise<LlcResult> {
  const f = parseStatCsv(text);
  if (typeof f === "string") return { ok: false, message: f };
  const col = (c: string) => f.header.indexOf(c);
  const [cOffId, cOff, cAsId, cAs, cType, cFlag] = ["OFFICEID", "OFFICENAME", "ASSOCIATEID", "ASSOCIATENAME", "STATISTICSTYPE", "ACTIVE_FLAG"].map(col);
  const statIdx = STAT_COLUMNS.map(col);

  const db = supabaseClosingAdmin();
  const [rows, aRes, asRes, oRes, mapping] = await Promise.all([
    fetchActiveLines(f.year),
    db.from("agents").select("id,name,full_name,sheet_name,aliases").limit(5000),
    db.from("agent_assignments").select("agent_id,office_id").limit(10000),
    db.from("offices").select("id,induk_name").limit(1000),
    loadMapping(),
  ]);
  for (const r of [aRes, asRes, oRes]) if (r.error) throw new Error(r.error.message);
  const agents = new Map((aRes.data as Agent[]).map((a) => [a.id, a]));
  const indukOfOffice = new Map((oRes.data ?? []).map((o) => [o.id as string, o.induk_name as string]));
  const allInduk = [...new Set(indukOfOffice.values())].sort();

  const lines = rows.flatMap((r) => (r.periods ? [{ agent_id: r.agent_id, induk: r.offices?.induk_name ?? "", month: r.periods.month, komisi_gross: r.komisi_gross, res_comm: r.res_comm, lsl: r.lsl, psr: r.psr, solo_cobroke: r.solo_cobroke }] : []));
  const stats = computeStats(lines, f.month);
  // GC YTD per (induk, agen) dan per induk.
  const gcAgent = new Map<string, number>(), gcInduk = new Map<string, number>();
  for (const l of lines) {
    if (l.month > f.month || !l.agent_id) continue;
    const v = Number(l.komisi_gross) || 0;
    gcAgent.set(`${officeKey(l.induk)}|${l.agent_id}`, (gcAgent.get(`${officeKey(l.induk)}|${l.agent_id}`) ?? 0) + v);
    gcInduk.set(l.induk, (gcInduk.get(l.induk) ?? 0) + v);
  }

  // 1) Kantor file → induk: pilihan tersimpan, lalu nama sama.
  const byKey = new Map(allInduk.map((i) => [officeKey(i), i]));
  const fileOffices = new Map<string, string>();
  for (const r of f.rows) fileOffices.set(r[cOffId], r[cOff]);
  const officeInduk = new Map<string, string>();
  for (const [id, name] of fileOffices) {
    const pick = mapping.offices[id];
    const ind = pick === NONE ? undefined : pick ?? byKey.get(officeKey(name));
    if (ind) officeInduk.set(id, ind);
  }
  const mappedInduk = new Set(officeInduk.values());
  const needOffices: NeedOffice[] = [...fileOffices].filter(([id]) => !officeInduk.has(id) && mapping.offices[id] !== NONE)
    .map(([officeId, name]) => ({ officeId, name, options: [...allInduk].sort((a, b) => nameScore(name.replace(/^REMAX\s+/i, ""), b) - nameScore(name.replace(/^REMAX\s+/i, ""), a)) }));

  // 2) Associate → agen. Kandidat per kantor: agen yang pernah bertugas di induk itu atau punya GC di sana.
  const candidates = new Map<string, Set<string>>();
  const addCand = (induk: string, id: string) => { const k = officeKey(induk); candidates.set(k, (candidates.get(k) ?? new Set()).add(id)); };
  for (const a of asRes.data ?? []) { const ind = indukOfOffice.get(a.office_id as string); if (ind) addCand(ind, a.agent_id as string); }
  for (const l of lines) if (l.agent_id) addCand(l.induk, l.agent_id);
  // Nama lengkap/laporan/alias dulu; nama panggilan (sering satu kata, mis. "DEVI") hanya kalau tidak ada yang cocok.
  const namesOf = (a: Agent, nick: boolean) => (nick ? [a.name] : [a.full_name, a.sheet_name, ...(a.aliases ?? [])]).filter(Boolean).map((n) => nameTokens(n));
  const tokensOf = new Map([...agents.values()].map((a) => [a.id, namesOf(a, false)]));
  const nickOf = new Map([...agents.values()].map((a) => [a.id, namesOf(a, true)]));

  const assocOffice = new Map<string, { officeId: string; name: string; inactive: boolean }>();
  for (const r of f.rows) assocOffice.set(r[cAsId], { officeId: r[cOffId], name: r[cAs], inactive: (r[cFlag] ?? "").toUpperCase() === "INACTIVE" });
  const assocAgent = new Map<string, string>();
  for (const [asId, a] of assocOffice) {
    const ind = officeInduk.get(a.officeId);
    if (!ind) continue;
    const t = nameTokens(a.name);
    const pool = [...(candidates.get(officeKey(ind)) ?? [])];
    let hits = pool.filter((id) => tokensOf.get(id)?.some((x) => nameMatches(t, x)));
    if (!hits.length) hits = pool.filter((id) => nickOf.get(id)?.some((x) => nameMatches(t, x)));
    if (hits.length === 1) assocAgent.set(asId, hits[0]);
  }
  // Satu agen hanya untuk satu associate. Dua associate cocok ke agen yang sama ("Tan Cynthia" & "Tan Tirta Cynthia"):
  // yang namanya paling mirip menang; kalau sama mirip, keduanya dipilih manual.
  const byAgent = new Map<string, string[]>();
  for (const [as, ag] of assocAgent) byAgent.set(ag, [...(byAgent.get(ag) ?? []), as]);
  for (const [ag, list] of byAgent) {
    if (list.length < 2) continue;
    const a = agents.get(ag)!;
    const score = (as: string) => Math.max(...[a.full_name, a.sheet_name, a.name].filter(Boolean).map((n) => nameScore(n!, assocOffice.get(as)!.name)));
    const ranked = list.map((as) => [as, score(as)] as const).sort((x, y) => y[1] - x[1]);
    for (const [as] of ranked.slice(ranked[0][1] - ranked[1][1] > 0.05 ? 1 : 0)) assocAgent.delete(as);
  }
  // Pilihan manual menang: agen → associate (atau "none" = tidak ada di file).
  for (const [agentId, asId] of Object.entries(mapping.agents)) {
    for (const [k, v] of [...assocAgent]) if (v === agentId || (asId !== NONE && k === asId)) assocAgent.delete(k);
    if (asId !== NONE && assocOffice.has(asId)) assocAgent.set(asId, agentId);
  }
  const agentAssoc = new Map([...assocAgent].map(([as, ag]) => [ag, as]));

  // 3) Agen ber-GC di kantor yang ada di file tapi belum punya associate → pilih manual.
  const needAgents: NeedAgent[] = [];
  const otherOffice: NonNullable<NonNullable<LlcResult>["otherOffice"]> = [];
  for (const [k, gc] of gcAgent) {
    const [key, agentId] = k.split("|");
    const induk = byKey.get(key) ?? key;
    if (!mappedInduk.has(induk) || Math.abs(gc) < 0.005 || mapping.agents[agentId] === NONE) continue;
    const own = agentAssoc.get(agentId);
    if (own) {
      // Keputusan HQ: hanya GC kantor yang tertulis di baris associate. GC agen di kantor lain tidak ikut, ditampilkan saja.
      const fo = assocOffice.get(own)!;
      if (officeInduk.get(fo.officeId) !== induk) otherOffice.push({ name: agents.get(agentId)?.name ?? "?", induk, fileOffice: fileOffices.get(fo.officeId) ?? "", gc });
      continue;
    }
    const a = agents.get(agentId);
    const name = a?.full_name || a?.name || "?";
    const offIds = [...officeInduk].filter(([, i]) => i === induk).map(([id]) => id);
    const options = [...assocOffice].filter(([, x]) => offIds.includes(x.officeId))
      .map(([id, x]) => ({ id, label: `${x.name}${assocAgent.has(id) ? ` (sudah: ${agents.get(assocAgent.get(id)!)?.name ?? "?"})` : ""}${x.inactive ? " · INACTIVE" : ""}`, score: Math.max(...[a?.full_name, a?.name, a?.sheet_name].filter(Boolean).map((n) => nameScore(n!, x.name)), 0) - (assocAgent.has(id) ? 1 : 0) }))
      .sort((p, q) => q.score - p.score);
    // Saran terpilih otomatis (tinggal disimpan) kalau jelas paling mirip dan associate itu belum dipakai agen lain.
    const [best, second] = options;
    const suggested = best && best.score >= SUGGEST_MIN && (!second || best.score - second.score >= SUGGEST_GAP) && !assocAgent.has(best.id) ? best.id : null;
    needAgents.push({ agentId, name, induk, gc, officeId: offIds[0], options, suggested });
  }
  needAgents.sort((p, q) => p.induk.localeCompare(q.induk) || q.gc - p.gc);

  // 4) Isi kolom. Semua baris ditulis ulang (file dari LLC kosong; angka lama tidak dipakai).
  const filled: PreviewRow[] = [];
  let fileTotal = 0;
  const inactiveWithGc = new Set<string>();
  for (const r of f.rows) {
    const ind = officeInduk.get(r[cOffId]);
    const agentId = assocAgent.get(r[cAsId]);
    const type = r[cType] === "COMM" ? "COMM" : r[cType] === "RES" ? "RES" : null;
    const s = ind && agentId && type ? stats.get(statKey(ind, agentId, type)) : undefined;
    const cells = statCells(s, f.sep);
    statIdx.forEach((ci, i) => { r[ci] = cells[i]; });
    if (cells[0]) {
      fileTotal += s!.commission;
      const inactive = (r[cFlag] ?? "").toUpperCase() === "INACTIVE";
      if (inactive) inactiveWithGc.add(`${r[cOff]} · ${r[cAs]}`);
      filled.push({ office: r[cOff], associate: r[cAs], agent: agents.get(agentId!)?.name ?? "", type: type!, cells, inactive });
    }
  }
  const systemTotal = [...mappedInduk].reduce((a, i) => a + (gcInduk.get(i) ?? 0), 0);
  const missingInduk = [...gcInduk].filter(([i, gc]) => !mappedInduk.has(i) && Math.abs(gc) >= 0.005).map(([induk, gc]) => ({ induk, gc })).sort((a, b) => b.gc - a.gc);
  const out = fileName.replace(/\.csv$/i, "").trim();
  return {
    ok: true, message: `${filled.length} baris terisi dari ${f.rows.length} baris (${assocOffice.size} associate).`,
    year: f.year, month: f.month, rows: f.rows.length, associates: assocOffice.size,
    filled, csv: serializeStatCsv(f), fileName: `${out || "YTDStatUpload"} - terisi.csv`,
    needOffices, needAgents, missingInduk, inactiveWithGc: [...inactiveWithGc], otherOffice, totals: { file: fileTotal, system: systemTotal },
  };
}
