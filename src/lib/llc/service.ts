import "server-only";

import ExcelJS from "exceljs";
import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { fetchActiveLines } from "@/lib/supabase/fetch-lines";
import { computeStats, llcValue, nameMatches, nameScore, nameTokens, officeKey, parseStatCsv, suggestAgents, serializeStatCsv, STAT_COLUMNS, statCells, statKey, type StatFile, type StatType } from "@/lib/llc/ytd";

// Isi laporan REMAX LLC (YTDStatUpload) dari data closing. Pencocokan kantor & agen yang dipilih manual disimpan
// sementara sebagai JSON di Storage (bucket privat llc-reporting, mapping.json), tanpa tabel baru. File yang di-upload
// juga disimpan di sana (uploads/YYYY-MM.json) supaya bisa dibuka lagi. Bucket foto ma-photos
// hanya menerima gambar, jadi pakai bucket sendiri; dibuat otomatis saat pertama menyimpan.

const BUCKET = "llc-reporting";
const MAP_PATH = "mapping.json";
const NONE = "none"; // agen memang tidak ada di file LLC
const LIKELY_MIN = 0.5; // associate belum cocok ditandai "kemungkinan ada GC" kalau ada agen ber-GC di kantornya yang namanya mirip

// offices: OFFICEID file → induk; assocs: ASSOCIATEID → agent_id (atau "none").
// agents (agent_id → ASSOCIATEID) = pilihan versi lama, tetap dipakai.
export type LlcMapping = { offices: Record<string, string>; agents: Record<string, string>; assocs: Record<string, string> };

const storage = () => supabaseClosingAdmin().storage.from(BUCKET);

export async function loadMapping(): Promise<LlcMapping> {
  const { data, error } = await storage().download(MAP_PATH);
  if (error || !data) return { offices: {}, agents: {}, assocs: {} }; // belum pernah disimpan
  try {
    const j = JSON.parse(await data.text()) as Partial<LlcMapping>;
    return { offices: j.offices ?? {}, agents: j.agents ?? {}, assocs: j.assocs ?? {} };
  } catch {
    return { offices: {}, agents: {}, assocs: {} };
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
  const next: LlcMapping = { offices: { ...cur.offices, ...patch.offices }, agents: { ...cur.agents, ...patch.agents }, assocs: { ...cur.assocs, ...patch.assocs } };
  for (const m of [next.offices, next.agents, next.assocs]) for (const k of Object.keys(m)) if (m[k] === "") delete m[k];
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
// Associate di file yang belum cocok ke agen sistem. Agen dicari sendiri oleh admin dari semua agen master (agentList).
// likely = ada agen ber-GC di kantor itu yang namanya mirip (ditampilkan lebih dulu); bukan saran pilihan.
// suggestions = id agen master yang namanya mirip (paling mirip dulu); suggested = dipilih otomatis (admin tinggal cek).
export type NeedAssoc = { assocId: string; name: string; office: string; likely: boolean; suggestions: string[]; suggested: string | null };
export type AgentOption = { id: string; name: string; code: string; induk: string; status: string };
export type NeedOffice = { officeId: string; name: string; options: string[] };
export type PreviewRow = { office: string; associate: string; agent: string; agentId: string | null; type: StatType; cells: string[]; inactive: boolean };
export type LlcResult = {
  ok: boolean; message: string;
  year?: number; month?: number; rows?: number; associates?: number;
  filled?: PreviewRow[]; csv?: string; xlsx?: string; fileName?: string;
  needOffices?: NeedOffice[]; needAssocs?: NeedAssoc[]; agentList?: AgentOption[];
  inactiveWithGc?: string[];
  matched?: number; // associate di file yang cocok ke agen sistem
  totals?: { file: number };
  savedKey?: string; // periode file di "Upload tersimpan" (uploads/<key>.json)
} | null;

type Agent = { id: string; name: string; full_name: string | null; sheet_name: string | null; aliases: string[] | null; employee_code: string; status: string };

export async function fillLlc(text: string, fileName: string): Promise<LlcResult> {
  const f = parseStatCsv(text);
  if (typeof f === "string") return { ok: false, message: f };
  const col = (c: string) => f.header.indexOf(c);
  const [cOffId, cOff, cAsId, cAs, cType, cFlag] = ["OFFICEID", "OFFICENAME", "ASSOCIATEID", "ASSOCIATENAME", "STATISTICSTYPE", "ACTIVE_FLAG"].map(col);
  const statIdx = STAT_COLUMNS.map(col);

  const db = supabaseClosingAdmin();
  const [rows, aRes, asRes, oRes, mapping] = await Promise.all([
    fetchActiveLines(f.year),
    db.from("agents").select("id,name,full_name,sheet_name,aliases,employee_code,status").limit(5000),
    db.from("agent_assignments").select("agent_id,office_id,end_date").limit(10000),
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
  const gcAgent = new Map<string, number>();
  for (const l of lines) {
    if (l.month > f.month || !l.agent_id) continue;
    const v = Number(l.komisi_gross) || 0;
    gcAgent.set(`${officeKey(l.induk)}|${l.agent_id}`, (gcAgent.get(`${officeKey(l.induk)}|${l.agent_id}`) ?? 0) + v);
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
  // Pilihan manual menang: versi lama agen → associate, lalu associate → agen ("none" = bukan agen sistem).
  for (const [agentId, asId] of Object.entries(mapping.agents)) {
    for (const [k, v] of [...assocAgent]) if (v === agentId || (asId !== NONE && k === asId)) assocAgent.delete(k);
    if (asId !== NONE && assocOffice.has(asId)) assocAgent.set(asId, agentId);
  }
  for (const [asId, agentId] of Object.entries(mapping.assocs)) {
    if (!assocOffice.has(asId)) continue;
    for (const [k, v] of [...assocAgent]) if (k === asId || (agentId !== NONE && v === agentId)) assocAgent.delete(k);
    if (agentId !== NONE && agents.has(agentId)) assocAgent.set(asId, agentId);
  }

  // 3) Hanya associate yang ada di file (template LLC); agen sistem yang tidak ada di file tidak ditambahkan.
  //    Semua associate yang belum cocok bisa dicocokkan manual; yang kemungkinan punya GC ditandai likely.
  const used = new Set(assocAgent.values());
  const needAssocs: NeedAssoc[] = [];
  // Kandidat saran: agen yang pernah di kantor itu + semua agen master yang punya kata nama yang sama.
  const byToken = new Map<string, Set<string>>();
  for (const a of agents.values()) for (const n of [a.full_name, a.name, a.sheet_name, ...(a.aliases ?? [])]) for (const t of nameTokens(n)) if (t.length >= 3) byToken.set(t, (byToken.get(t) ?? new Set()).add(a.id));
  for (const [asId, x] of assocOffice) {
    const ind = officeInduk.get(x.officeId);
    if (!ind || assocAgent.has(asId) || mapping.assocs[asId] === NONE) continue;
    const likely = [...(candidates.get(officeKey(ind)) ?? [])].some((id) => {
      if (used.has(id) || (gcAgent.get(`${officeKey(ind)}|${id}`) ?? 0) <= 0.005) return false;
      const ag = agents.get(id);
      return [ag?.full_name, ag?.name, ag?.sheet_name].some((n) => n && nameScore(n, x.name) >= LIKELY_MIN);
    });
    const local = candidates.get(officeKey(ind)) ?? new Set<string>();
    const pool = new Set(local);
    for (const t of nameTokens(x.name)) for (const id of byToken.get(t) ?? []) pool.add(id);
    const cands = [...pool].filter((id) => !used.has(id)).map((id) => {
      const ag = agents.get(id)!;
      return { id, names: [ag.full_name, ag.sheet_name, ...(ag.aliases ?? [])], nick: ag.name, sameOffice: local.has(id), gc: gcAgent.get(`${officeKey(ind)}|${id}`) ?? 0 };
    });
    const s = suggestAgents(x.name, cands);
    needAssocs.push({ assocId: asId, name: x.name.trim(), office: fileOffices.get(x.officeId) ?? "", likely, suggestions: s.ids, suggested: s.pick });
  }
  // Satu agen tidak dipilih otomatis untuk dua associate sekaligus: yang bentrok hanya disarankan.
  const pickCount = new Map<string, number>();
  for (const n of needAssocs) if (n.suggested) pickCount.set(n.suggested, (pickCount.get(n.suggested) ?? 0) + 1);
  for (const n of needAssocs) if (n.suggested && pickCount.get(n.suggested)! > 1) n.suggested = null;
  needAssocs.sort((p, q) => Number(q.likely) - Number(p.likely) || p.office.localeCompare(q.office) || p.name.localeCompare(q.name));
  // Daftar cari agen: semua agen master dengan kode dan kantor (induk) saat ini.
  const curInduk = new Map<string, string>();
  for (const x of asRes.data ?? []) if (!x.end_date) { const ind = indukOfOffice.get(x.office_id as string); if (ind) curInduk.set(x.agent_id as string, ind); }
  const agentList: AgentOption[] = [...agents.values()]
    .map((ag) => ({ id: ag.id, name: ag.full_name || ag.name, code: ag.employee_code, induk: curInduk.get(ag.id) ?? "", status: ag.status }))
    .sort((p, q) => p.name.localeCompare(q.name));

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
      filled.push({ office: r[cOff], associate: r[cAs], agent: agents.get(agentId!)?.name ?? "", agentId: agentId ?? null, type: type!, cells, inactive });
    }
  }
  const out = fileName.replace(/\.(csv|xlsx)$/i, "").trim() || "YTDStatUpload";
  return {
    ok: true, message: `${filled.length} baris terisi dari ${f.rows.length} baris (${assocOffice.size} associate).`,
    year: f.year, month: f.month, rows: f.rows.length, associates: assocOffice.size,
    filled, csv: serializeStatCsv(f), xlsx: await statXlsx(f), fileName: `${out} - terisi`,
    needOffices, needAssocs, agentList, inactiveWithGc: [...inactiveWithGc], matched: assocAgent.size, totals: { file: fileTotal },
  };
}

// File terisi versi .xlsx (kolom & urutan baris sama dengan CSV; kolom statistik berupa angka). Base64 untuk diunduh di browser.
async function statXlsx(f: StatFile): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "REMAX HQ Reporting Closing";
  const ws = wb.addWorksheet("YTDStatUpload");
  const stat = new Set(STAT_COLUMNS.map((c) => f.header.indexOf(c)));
  ws.addRow(f.header).font = { bold: true };
  for (const r of f.rows) ws.addRow(r.map((v, i) => (stat.has(i) ? llcValue(v) : v)));
  f.header.forEach((h, i) => { ws.getColumn(i + 1).width = Math.max(10, Math.min(32, h.length + 2)); });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer()).toString("base64");
}
