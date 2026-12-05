import { BULAN } from "@/components/ui";
import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { fetchActiveLines } from "@/lib/supabase/fetch-lines";

// GET /agen/<id>?tahun=YYYY: ringkasan agen untuk panel detail di Laporan Bulanan & Data Tahunan (baca saja).
// Isi sama dengan panel agen di Master: riwayat kantor, transaksi per kantor & transaksi terakhir di tahun itu.
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;
const RECENT = 12;

export type AgentPeek = {
  id: string; code: string | null; name: string; nick: string; role: string; status: string; aliases: string[];
  history: { office: string; start: string; end: string | null; alasan: string | null }[];
  year: number; perOffice: { office: string; n: number; gc: number }[];
  recent: { periode: string; office: string; tanggal: string | null; alamat: string | null; closing: string | null; lsl: string | null; gc: number }[];
};

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "ID agen tidak valid." }, { status: 400 });
  const year = Number(new URL(req.url).searchParams.get("tahun")) || new Date().getFullYear();
  const db = supabaseClosingAdmin();
  const [a, asg, offs, lines] = await Promise.all([
    db.from("agents").select("id,employee_code,name,full_name,aliases,role,status").eq("id", id).maybeSingle(),
    db.from("agent_assignments").select("office_id,start_date,end_date,alasan").eq("agent_id", id).order("start_date"),
    db.from("offices").select("id,cabang_name").limit(1000),
    fetchActiveLines(year),
  ]);
  for (const r of [a, asg, offs]) if (r.error) return Response.json({ error: r.error.message }, { status: 500 });
  if (!a.data) return Response.json({ error: "Agen tidak ditemukan." }, { status: 404 });
  const officeName = new Map((offs.data ?? []).map((o) => [o.id as string, o.cabang_name as string]));
  const mine = lines.filter((l) => l.agent_id === id);
  const per = new Map<string, { n: number; gc: number }>();
  for (const l of mine) {
    const k = l.offices?.cabang_name ?? "?";
    const s = per.get(k) ?? { n: 0, gc: 0 };
    per.set(k, { n: s.n + 1, gc: s.gc + (Number(l.komisi_gross) || 0) });
  }
  const key = (l: (typeof mine)[number]) => `${String(l.periods?.month ?? 0).padStart(2, "0")}|${l.tanggal_transaksi ?? ""}`;
  const ag = a.data;
  const body: AgentPeek = {
    id, code: ag.employee_code, name: ag.full_name || ag.name, nick: ag.name, role: ag.role, status: ag.status, aliases: ag.aliases ?? [],
    history: (asg.data ?? []).map((h) => ({ office: officeName.get(h.office_id) ?? "?", start: h.start_date, end: h.end_date, alasan: h.alasan })),
    year, perOffice: [...per].map(([office, s]) => ({ office, ...s })).sort((x, y) => y.gc - x.gc),
    recent: [...mine].sort((x, y) => key(y).localeCompare(key(x))).slice(0, RECENT).map((l) => ({
      periode: l.periods ? `${BULAN[l.periods.month - 1]} ${l.periods.year}` : "—", office: l.offices?.cabang_name ?? "?",
      tanggal: l.tanggal_transaksi, alamat: l.alamat, closing: l.closing_code, lsl: l.lsl, gc: Number(l.komisi_gross) || 0,
    })),
  };
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
