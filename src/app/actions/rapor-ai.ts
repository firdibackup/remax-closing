"use server";

import { askAi } from "@/lib/ai/ninerouter";
import { loadRapor } from "@/lib/kantor/data";
import { agentLines, composition, kotaSums, median, monthly, officeSums, rankOf } from "@/lib/kantor/rapor";

// Analisis AI di Rapor Kantor (9router). Hanya angka ringkasan yang dikirim: nama panggilan agen, tanpa Agent ID, alamat, atau kontak.
// mode "kantor" = bahan kunjungan BD; "wilayah" = riset pasar kota kantor ini (pengetahuan umum model, bukan data sistem).
export type AiResult = { ok: true; text: string } | { ok: false; message: string } | null;

const UUID = /^[0-9a-f-]{36}$/i;
const TOP_AGENTS = 10;
const jt = (n: number) => Math.round(n / 100_000) / 10; // juta, 1 desimal
const pct = (x: number) => Math.round(x * 100);

const SYSTEM = [
  "Anda analis business development REMAX Indonesia. Tulis dalam Bahasa Indonesia yang sederhana untuk tim BD yang akan mengunjungi kantor.",
  "GC = gross commission (total komisi). Angka uang dalam juta rupiah. Data tahun berjalan = Januari sampai bulan laporan.",
  "Pakai hanya angka yang diberikan; jangan mengarang angka, nama, atau penyebab. Kalau menduga, tulis sebagai dugaan yang perlu dicek.",
  "Format: teks biasa tanpa Markdown (tanpa tanda bintang atau pagar), judul bagian bernomor, poin diawali tanda '-'. Maksimal 250 kata.",
].join(" ");

const PROMPT = {
  kantor: "Buat bahan kunjungan untuk kantor ini: 1) kondisi singkat (naik/turun, dibanding kantor lain dan kota yang sama), 2) tiga hal yang perlu dibahas, 3) tiga pertanyaan untuk franchise owner, 4) satu saran tindakan per agen yang perlu perhatian.",
  wilayah: "Buat riset wilayah untuk kota kantor ini: 1) posisi kota ini dibanding kota lain di data REMAX, 2) persaingan kantor REMAX di kota yang sama, 3) gambaran umum pasar properti kota itu dari pengetahuan umum Anda (tandai bagian ini 'perlu dicek, bukan data sistem'), 4) dua peluang dan dua risiko untuk kantor ini.",
} as const;

export async function analyzeRapor(_: AiResult, fd: FormData): Promise<AiResult> {
  const id = String(fd.get("office") ?? ""), mode = String(fd.get("mode") ?? "");
  const year = Number(fd.get("tahun")), month = Number(fd.get("bulan"));
  if (!UUID.test(id) || !(mode === "kantor" || mode === "wilayah") || !Number.isInteger(year) || !(month >= 1 && month <= 12)) return { ok: false, message: "Permintaan tidak valid." };
  try {
    const r = await loadRapor(id, year);
    if (!r) return { ok: false, message: "Kantor tidak ditemukan." };
    const sums = officeSums(r.lines, r.peers, month, r.active);
    const me = sums.find((s) => s.id === id)!;
    const sameKota = sums.filter((s) => s.kota && s.kota === r.office.kota);
    const m = monthly(r.mine);
    const agents = agentLines(r.mine, month, r.active.get(id) ?? [], r.byId);
    const ytdLines = r.mine.filter((l) => (l.periods?.month ?? 99) <= month);
    const comp = composition(ytdLines);
    const withGc = sums.filter((s) => s.gc > 0);
    const data = {
      kantor: r.office.cabang_name, induk: r.office.induk_name, kota: r.office.kota ?? "belum diisi", tahun: year, bulan_laporan: month,
      gc_per_bulan_juta: m.gc.slice(0, month).map(jt), closing_per_bulan: m.count.slice(0, month), agen_closing_per_bulan: m.agents.slice(0, month),
      gc_tahun_juta: jt(me.gc), closing_tahun: me.count, peringkat_nasional: rankOf(sums, id), agen_aktif: me.active,
      porsi_gc_agen_teratas_persen: pct(me.topShare), porsi_gc_2_agen_teratas_persen: pct(me.top2Share),
      nilai_tengah_kantor_lain: { gc_tahun_juta: jt(median(withGc.map((s) => s.gc))), gc_per_closing_juta: jt(median(withGc.map((s) => s.avgTx))), porsi_2_agen_teratas_persen: pct(median(withGc.map((s) => s.top2Share))) },
      komposisi: Object.fromEntries(Object.entries(comp).map(([k, v]) => [k, v.map((x) => ({ jenis: x.label, closing: x.count, gc_juta: jt(x.gc) }))])),
      agen: agents.slice(0, TOP_AGENTS).map((a) => ({ nama: a.name, closing: a.count, gc_juta: jt(a.gc), porsi_persen: pct(a.share), bulan_closing_terakhir: a.last })),
      agen_aktif_belum_closing_tahun_ini: agents.filter((a) => a.state === "belum").length,
      agen_tanpa_closing_3_bulan_terakhir: agents.filter((a) => a.state === "lama").length,
      kantor_sekota: sameKota.map((s) => ({ kantor: s.name, gc_tahun_juta: jt(s.gc), closing: s.count, agen_aktif: s.active })),
      kota_nasional: kotaSums(sums).slice(0, 20).map((k) => ({ kota: k.kota, kantor: k.offices, gc_tahun_juta: jt(k.gc), porsi_persen: pct(k.share), gc_per_agen_juta: jt(k.perAgent) })),
    };
    const text = await askAi(SYSTEM, `${PROMPT[mode]}\n\nData:\n${JSON.stringify(data)}`);
    return { ok: true, text };
  } catch (e) {
    console.error("[rapor-ai]", e);
    return { ok: false, message: e instanceof Error ? e.message : "Analisis AI gagal." };
  }
}
