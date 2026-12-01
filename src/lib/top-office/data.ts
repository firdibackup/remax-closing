import "server-only";

import { fetchActiveLines } from "@/lib/supabase/fetch-lines";
import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { rankOffice } from "@/lib/closing/rekap";
import { officeLabel } from "@/lib/top-ma/format";
import { ensurePhotos } from "@/lib/top-ma/photos";
import { OFFICE_SLOTS } from "@/lib/top-office/render";
import { loadOfficePhotos, officeKey } from "@/lib/top-office/photos";

// Peringkat Top Office (halaman /top-office) dan isi poster Top 5 Office. Satu sumber supaya poster = tabel.

export async function loadOfficeRanking(year: number, month: number) {
  const rows = await fetchActiveLines(year);
  const monthsWithData = [...new Set(rows.map((r) => r.periods?.month ?? 0))].filter(Boolean).sort((a, b) => a - b);
  return { ranked: rankOffice(rows, month), monthsWithData };
}

export type OfficePhotoState = "manual" | "bo" | "none";
export type OfficeEntry = {
  rank: number;
  induk: string;
  gc: number;
  count: number;
  office: string; // default nama di poster (tanpa "REMAX")
  bo: { agentId: string; name: string } | null; // Franchise Owner di master, sumber foto default
  boCount: number;
  photo: { state: OfficePhotoState; transparent: boolean; path: string | null; thumb: string | null; updatedAt: string | null; note: string | null };
};

type Fo = { id: string; name: string; employee_code: string };
type Assignment = { agent_id: string; office_id: string; start_date: string; end_date: string | null };

const pad = (n: number) => String(n).padStart(2, "0");

// Franchise Owner per office induk yang bertugas di bulan itu (role master = franchise_owner). Lebih dari satu → urut nama.
async function ownersByInduk(year: number, month: number): Promise<Map<string, Fo[]>> {
  const db = supabaseClosingAdmin();
  const { data: fo, error } = await db.from("agents").select("id,name,employee_code").eq("role", "franchise_owner").limit(1000);
  if (error) throw new Error(`Gagal baca Franchise Owner: ${error.message}`);
  if (!fo?.length) return new Map();
  const [asg, offs] = await Promise.all([
    db.from("agent_assignments").select("agent_id,office_id,start_date,end_date").in("agent_id", fo.map((a) => a.id)).limit(5000),
    db.from("offices").select("id,induk_name").limit(1000),
  ]);
  if (asg.error || offs.error) throw new Error(`Gagal baca kantor Franchise Owner: ${(asg.error ?? offs.error)!.message}`);
  const start = `${year}-${pad(month)}-01`;
  const end = `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`;
  const indukOf = new Map((offs.data ?? []).map((o) => [o.id as string, o.induk_name as string]));
  const byId = new Map((fo as Fo[]).map((a) => [a.id, a]));
  const out = new Map<string, Fo[]>();
  for (const a of (asg.data ?? []) as Assignment[]) {
    if (a.start_date > end || (a.end_date && a.end_date < start)) continue;
    const induk = indukOf.get(a.office_id), agent = byId.get(a.agent_id);
    if (!induk || !agent) continue;
    const list = out.get(induk) ?? [];
    if (!list.some((x) => x.id === agent.id)) out.set(induk, [...list, agent].sort((x, y) => x.name.localeCompare(y.name)));
  }
  return out;
}

// Isi poster: peringkat 1–5 bulan itu. Foto: upload manual per office → foto Franchise Owner (diambil dari Genius
// sekali, sama dengan Top MA) → kosong.
export async function loadOfficePosterEntries(year: number, month: number): Promise<{ entries: OfficeEntry[]; geniusErrors: string[] }> {
  const { ranked } = await loadOfficeRanking(year, month);
  const top = ranked.slice(0, OFFICE_SLOTS);
  const [owners, manual] = await Promise.all([ownersByInduk(year, month), loadOfficePhotos()]);
  const bos = top.flatMap((o) => owners.get(o.induk)?.slice(0, 1) ?? []);
  const { rows, errors } = await ensurePhotos(bos.map((b) => ({ id: b.id, employee_code: b.employee_code })));
  const entries = top.map((o, i): OfficeEntry => {
    const list = owners.get(o.induk) ?? [];
    const bo = list[0];
    const own = manual.get(officeKey(o.induk));
    const boPhoto = bo ? rows.get(bo.id) : undefined;
    const photo: OfficeEntry["photo"] = own
      ? { state: "manual", transparent: own.transparent, path: own.path, thumb: `/top-office/foto?${new URLSearchParams({ induk: o.induk, v: own.updatedAt })}`, updatedAt: own.updatedAt, note: null }
      : bo && boPhoto?.path
        ? { state: "bo", transparent: boPhoto.transparent, path: boPhoto.path, thumb: `/top-ma/foto/${bo.id}?v=${encodeURIComponent(boPhoto.updated_at)}`, updatedAt: boPhoto.updated_at, note: null }
        : { state: "none", transparent: false, path: null, thumb: null, updatedAt: null, note: bo ? boPhoto?.note ?? "Foto Franchise Owner belum ada di Genius." : "Belum ada Franchise Owner di master untuk office ini." };
    return { rank: i + 1, induk: o.induk, gc: o.gc, count: o.count, office: officeLabel(o.induk), bo: bo ? { agentId: bo.id, name: bo.name } : null, boCount: list.length, photo };
  });
  return { entries, geniusErrors: errors };
}
