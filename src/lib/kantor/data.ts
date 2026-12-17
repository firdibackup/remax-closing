import "server-only";

import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { fetchActiveLines, type LineRow } from "@/lib/supabase/fetch-lines";
import { cached } from "@/lib/closing/cache";
import { activeByOffice, type RAgent, type RAssign } from "@/lib/kantor/rapor";

// Data halaman Rapor Kantor: semua kantor (dengan kota), agen + penempatan, baris closing satu tahun (cache bersama).
export type KantorRow = { id: string; office_code: string; cabang_name: string; induk_name: string; kategori: string; status: string; report_channel: string | null; alamat: string | null; kota: string | null; maps_url: string | null };

export const loadMasters = () => cached("rapor-kantor-master", async () => {
  const db = supabaseClosingAdmin();
  const [o, a, s] = await Promise.all([
    db.from("offices").select("id,office_code,cabang_name,induk_name,kategori,status,report_channel,alamat,kota,maps_url").order("cabang_name").limit(1000),
    db.from("agents").select("id,name,employee_code,status").limit(5000),
    db.from("agent_assignments").select("agent_id,office_id,start_date").limit(10000),
  ]);
  for (const r of [o, a, s]) if (r.error) throw new Error(`Gagal baca master: ${r.error.message}`);
  const agents = a.data as RAgent[];
  return { offices: o.data as KantorRow[], agents, byId: new Map(agents.map((x) => [x.id, x])), active: activeByOffice(agents, s.data as RAssign[]) };
});

export async function loadRapor(officeId: string, year: number) {
  const [m, lines] = await Promise.all([loadMasters(), fetchActiveLines(year)]);
  const office = m.offices.find((o) => o.id === officeId);
  if (!office) return null;
  // Pembanding: kantor aktif + kantor ini (kalau sudah tutup tetap tampil di rapornya sendiri).
  const peers = m.offices.filter((o) => /aktif/i.test(o.status) || o.id === officeId);
  const monthsWithData = [...new Set(lines.map((l) => l.periods?.month ?? 0))].filter(Boolean).sort((a, b) => a - b);
  return { office, peers, lines, mine: lines.filter((l) => l.cabang_id === officeId) as LineRow[], monthsWithData, ...m };
}
