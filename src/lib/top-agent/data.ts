import "server-only";

import { createHash } from "node:crypto";
import { after } from "next/server";
import sharp from "sharp";
import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { fetchActiveLines } from "@/lib/supabase/fetch-lines";
import { cached } from "@/lib/closing/cache";
import { loadPeriods } from "@/lib/closing/period-data";
import { periodState } from "@/lib/closing/periods";
import { posterName, posterOffice, titleCase } from "@/lib/top-ma/format";
import { downloadPhoto, ensurePhotos, loadPhotoRows, type PhotoRow } from "@/lib/top-ma/photos";
import { cutPlainBackground } from "@/lib/top-agent/cutout";
import { buildEntries, buildMonths, historyMonths, monthId, type Change, type Entry } from "@/lib/top-agent/rank";

// Data halaman publik /top-agent. Hanya bulan yang sudah terkunci.
export const PHOTO_RANKS = 10;
const CUTOUT_RANKS = 5;
const MAX_YEARS = 2; // cukup untuk riwayat 12 bulan yang melewati pergantian tahun

type AgentInfo = { id: string; name: string; employee_code: string };

// Disimpan di cache data (dikosongkan setiap ada perubahan), jadi kunjungan publik tidak membebani Supabase.
const loadBoard = () => cached("top-agent", async () => {
  const locked = (await loadPeriods()).filter((p) => periodState(p) === "locked");
  const years = [...new Set(locked.map((p) => p.year))].sort((a, b) => b - a).slice(0, MAX_YEARS);
  const [lines, aRes] = await Promise.all([
    Promise.all(years.map(fetchActiveLines)),
    supabaseClosingAdmin().from("agents").select("id,name,employee_code").limit(5000),
  ]);
  if (aRes.error) throw new Error(`Gagal baca agen: ${aRes.error.message}`);
  return {
    months: buildMonths(lines.flat(), locked.filter((p) => years.includes(p.year))),
    agents: new Map((aRes.data as AgentInfo[]).map((a) => [a.id, a])),
  };
});

const loadMonth = async (bulan?: string) => {
  const { months, agents } = await loadBoard();
  const asked = months.findIndex((m) => m.list && monthId(m) === bulan);
  const at = asked >= 0 ? asked : months.findLastIndex((m) => m.list);
  return { months, agents, at, exact: asked >= 0, entries: at >= 0 ? buildEntries(months, at) : [] };
};

const photoRows = (id: string, ids: string[]) => cached(`top-agent-foto:${id}`, () => loadPhotoRows(ids));
const topIds = (entries: Entry[]) => entries.slice(0, PHOTO_RANKS).flatMap((e) => e.agentId ?? []);

// Kode foto di URL: berubah kalau agen di peringkat itu atau fotonya berubah, jadi cache tidak pernah menampilkan wajah orang lain.
const photoCode = (row: PhotoRow) => createHash("sha256").update(`${row.agent_id}|${row.updated_at}`).digest("hex").slice(0, 16);

export type PublicAgent = { rank: number; name: string; reported: string; code: string | null; office: string; change: Change; streak: string | null; history: (number | null)[]; photo: string | null };
export type TopAgentView = { selected: string; months: { year: number; month: number }[]; options: { year: number; month: number }[]; agents: PublicAgent[] };

export async function loadTopAgents(bulan?: string): Promise<TopAgentView | null> {
  const { months, agents, at, entries } = await loadMonth(bulan);
  if (at < 0) return null;
  const selected = monthId(months[at]);
  const ids = topIds(entries);
  const rows = await photoRows(selected, ids);
  // Foto yang belum pernah diambil dicari ke Genius setelah halaman terkirim (sekali per masa cache), tampil di kunjungan berikutnya.
  const todo = ids.filter((id) => !rows.has(id)).flatMap((id) => agents.get(id) ?? []);
  if (todo.length) after(() => cached(`top-agent-ambil-foto:${selected}`, () => ensurePhotos(todo)).catch((e) => console.error("[top-agent foto]", e)));
  return {
    selected,
    months: historyMonths(months, at),
    options: months.filter((m) => m.list).map(({ year, month }) => ({ year, month })).reverse(),
    agents: entries.map((e): PublicAgent => {
      const row = e.agentId ? rows.get(e.agentId) : undefined;
      const agent = e.agentId ? agents.get(e.agentId) : undefined;
      return {
        rank: e.rank,
        name: posterName(agent?.name || e.ma), // nama panggilan master
        reported: titleCase(e.reported.join(" / ") || e.ma),
        code: agent?.employee_code || null,
        office: posterOffice(e.induk),
        change: e.change,
        streak: e.streak?.label ?? null,
        history: e.history,
        photo: e.rank <= PHOTO_RANKS && row?.path ? `/top-agent/foto/${selected}/${e.rank}?v=${photoCode(row)}` : null,
      };
    }),
  };
}

// Foto peringkat 1–10 bulan terkunci. URL memakai bulan + peringkat, bukan ID agen. null = tidak ada / kode sudah basi.
export async function loadTopAgentPhoto(bulan: string, rank: number, code: string): Promise<Buffer | null> {
  if (rank < 1 || rank > PHOTO_RANKS) return null;
  const { entries, exact } = await loadMonth(bulan);
  const id = exact ? entries[rank - 1]?.agentId : null;
  const row = id ? (await photoRows(bulan, topIds(entries))).get(id) : undefined;
  if (!row?.path || photoCode(row) !== code) return null;
  const png = await downloadPhoto(row.path);
  return rank <= CUTOUT_RANKS ? podiumPhoto(png, row.transparent) : sharp(png).resize(240, 360, { fit: "cover", position: "top" }).webp({ quality: 82 }).toBuffer();
}

const MAX_SIDE = 900;
const MIN_WIDTH = 300; // lebih kecil dari ini pecah di kartu besar (biasanya logo, bukan potret) → inisial
const BOX_RATIO = 0.8; // lebar : tinggi kotak foto podium
const FADE = 0.22;

async function podiumPhoto(png: Buffer, transparent: boolean): Promise<Buffer | null> {
  const { data, info } = await sharp(png).resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width < MIN_WIDTH) return null;
  const raw = { raw: { width: info.width, height: info.height, channels: 4 as const } };
  const cut = transparent ? data : cutPlainBackground(data, info.width, info.height);
  if (!cut) {
    // Latar ramai: foto utuh, sisi kirinya memudar ke kartu.
    const fade = Buffer.from(`<svg width="${info.width}" height="${info.height}"><defs><linearGradient id="g"><stop offset="0" stop-opacity="0"/><stop offset="${FADE}" stop-opacity="1"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
    return sharp(data, raw).composite([{ input: fade, blend: "dest-in" }]).webp({ quality: 84 }).toBuffer();
  }
  const trimmed = await sharp(cut, raw).png().toBuffer().then((b) => sharp(b).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true }));
  // Potret lebar ditambah ruang kosong di atas supaya bahu tidak terpotong di kotak yang tinggi.
  const top = Math.max(0, Math.ceil(trimmed.info.width / BOX_RATIO - trimmed.info.height));
  return sharp(trimmed.data).extend({ top, background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 86 }).toBuffer();
}
