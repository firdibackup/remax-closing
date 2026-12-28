"use server";

import { isAdminEmail } from "@/lib/auth";
import { AI_DOWN, AiError, askAi, searchConfigured, searchWeb } from "@/lib/ai/ninerouter";
import { allowAi } from "@/lib/ai/rate-limit";
import { sourcesPrompt, webQuery, type WebSource } from "@/lib/ai/web";
import { isPreset, PRESETS } from "@/lib/kantor/ai-presets";
import { areaSums, UNKNOWN_AREA, UNKNOWN_KEC } from "@/lib/kantor/area";
import { loadRapor } from "@/lib/kantor/data";
import { agentLines, composition, kotaSums, median, monthly, officeSums, rankOf } from "@/lib/kantor/rapor";
import { supabaseAuth } from "@/lib/supabase/auth-server";

// Tanya AI di Rapor Kantor (9router). Hanya angka ringkasan kantor yang dikirim: nama panggilan agen, tanpa Agent ID, alamat, atau kontak.
// Kecamatan adalah perkiraan dari teks alamat (lib/kantor/area.ts), dikirim sebagai jumlah per kecamatan saja.
// Web search (opsional): kata kunci hanya kota/kecamatan/tahun; hasilnya jadi konteks pasar bernomor [n] dan daftar sumber.
export type AiResult = { ok: true; question: string; text: string; sources: WebSource[]; web: string | null } | { ok: false; message: string } | null;

const UUID = /^[0-9a-f-]{36}$/i;
const TOP_AGENTS = 10;
const MAX_QUESTION = 300;
const jt = (n: number) => Math.round(n / 100_000) / 10; // juta, 1 desimal
const pct = (x: number) => Math.round(x * 100);

const SYSTEM = [
  "Anda analis business development REMAX Indonesia. Jawab dalam Bahasa Indonesia yang sederhana untuk tim BD yang akan mengunjungi kantor.",
  "GC = gross commission (total komisi). Angka uang dalam juta rupiah. Data tahun berjalan = Januari sampai bulan laporan; bulan terakhir bisa belum lengkap.",
  "Kecamatan adalah perkiraan dari teks alamat closing, bukan data resmi; sebut begitu kalau dipakai.",
  "Pakai hanya angka yang diberikan; jangan mengarang angka, nama, atau penyebab. Kalau menduga, tulis sebagai dugaan yang perlu dicek ke kantor.",
  "Setiap kali menyebut sekelompok agen (mis. belum closing atau tanpa closing 3 bulan terakhir), sebut semua namanya beserta bulan closing terakhirnya, jangan hanya jumlahnya.",
  "Tulis bulan dengan namanya (1 = Januari sampai 12 = Desember), bukan angka.",
  "Kalau ada bagian 'Hasil web', itu konteks pasar dari internet, bukan data REMAX, dan bisa kedaluwarsa: pakai hanya yang relevan, akhiri kalimatnya dengan nomor sumber seperti [1], dan jangan campur angkanya dengan angka kantor.",
  "Format wajib: judul bagian diawali '## ', isi berupa poin diawali '- ' (atau '1. ' bila berurutan). Urutan bagian: '## Ringkasan' (1-2 kalimat), '## Temuan dari data kantor', '## Konteks pasar dari web' (hanya bila ada hasil web yang relevan), '## Langkah berikutnya'. Kalau pertanyaan meminta susunan bernomor sendiri, pakai susunan itu sebagai judul bagian.",
  "Tebalkan (**...**) hanya angka atau nama kunci. Tanpa tabel, tanpa blok kode, tanpa kalimat pembuka atau penutup. Maksimal 300 kata.",
].join(" ");

export async function analyzeRapor(_: AiResult, fd: FormData): Promise<AiResult> {
  // Proxy sudah menolak yang belum login; dicek ulang karena action ini memakai kuota AI. Email juga kunci batas pemakaian.
  const { data: auth } = await (await supabaseAuth()).auth.getClaims();
  const email = auth?.claims.email;
  if (!isAdminEmail(email)) return { ok: false, message: "Silakan login dulu." };

  const id = String(fd.get("office") ?? ""), preset = String(fd.get("preset") ?? "");
  const free = String(fd.get("tanya") ?? "").trim().slice(0, MAX_QUESTION);
  const year = Number(fd.get("tahun")), month = Number(fd.get("bulan"));
  const question = isPreset(preset) ? PRESETS[preset][1] : free;
  if (!UUID.test(id) || !question || !Number.isInteger(year) || !(month >= 1 && month <= 12)) return { ok: false, message: "Tulis pertanyaan atau pilih salah satu pertanyaan siap pakai." };
  if (!allowAi(email!.toLowerCase())) return { ok: false, message: "Batas 3 pertanyaan per menit. Tunggu sebentar lalu coba lagi." };

  try {
    const r = await loadRapor(id, year);
    if (!r) return { ok: false, message: "Kantor tidak ditemukan." };
    const sums = officeSums(r.lines, r.peers, month, r.active);
    const me = sums.find((s) => s.id === id)!;
    const sameKota = sums.filter((s) => s.kota && s.kota === r.office.kota);
    const otherIds = new Set(sameKota.filter((s) => s.id !== id).map((s) => s.id));
    const upTo = (l: { periods?: { month: number } | null }) => (l.periods?.month ?? 99) <= month;
    const m = monthly(r.mine);
    const agents = agentLines(r.mine, month, r.active.get(id) ?? [], r.byId);
    const ytdLines = r.mine.filter(upTo);
    const comp = composition(ytdLines);
    const withGc = sums.filter((s) => s.gc > 0);
    const area = (xs: typeof ytdLines) => areaSums(xs).slice(0, 15).map((a) => ({ kecamatan: a.kecamatan, kota: a.kota, transaksi: a.count, gc_juta: jt(a.gc) }));
    const data = {
      kantor: r.office.cabang_name, induk: r.office.induk_name, kota: r.office.kota ?? "belum diisi", tahun: year, bulan_laporan: month,
      gc_per_bulan_juta: m.gc.slice(0, month).map(jt), closing_per_bulan: m.count.slice(0, month), agen_closing_per_bulan: m.agents.slice(0, month),
      gc_tahun_juta: jt(me.gc), closing_tahun: me.count, peringkat_nasional: rankOf(sums, id), agen_aktif: me.active,
      porsi_gc_agen_teratas_persen: pct(me.topShare), porsi_gc_2_agen_teratas_persen: pct(me.top2Share),
      nilai_tengah_kantor_lain: { gc_tahun_juta: jt(median(withGc.map((s) => s.gc))), gc_per_closing_juta: jt(median(withGc.map((s) => s.avgTx))), porsi_2_agen_teratas_persen: pct(median(withGc.map((s) => s.top2Share))) },
      komposisi: Object.fromEntries(Object.entries(comp).map(([k, v]) => [k, v.map((x) => ({ jenis: x.label, closing: x.count, gc_juta: jt(x.gc) }))])),
      agen: agents.slice(0, TOP_AGENTS).map((a) => ({ nama: a.name, closing: a.count, gc_juta: jt(a.gc), porsi_persen: pct(a.share), bulan_closing_terakhir: a.last })),
      // Daftar nama (bukan hanya jumlah) supaya AI bisa menyebut siapa saja yang perlu diarahkan.
      agen_aktif_belum_closing_tahun_ini: agents.filter((a) => a.state === "belum").map((a) => a.name),
      agen_tanpa_closing_3_bulan_terakhir: agents.filter((a) => a.state === "lama").map((a) => ({ nama: a.name, bulan_closing_terakhir: a.last, closing: a.count, gc_juta: jt(a.gc) })),
      kecamatan_perkiraan_kantor_ini: area(ytdLines),
      kecamatan_perkiraan_kantor_lain_sekota: area(r.lines.filter((l) => otherIds.has(l.cabang_id ?? "") && upTo(l))),
      kantor_sekota: sameKota.map((s) => ({ kantor: s.name, gc_tahun_juta: jt(s.gc), closing: s.count, agen_aktif: s.active })),
      kota_nasional: kotaSums(sums).slice(0, 15).map((k) => ({ kota: k.kota, kantor: k.offices, gc_tahun_juta: jt(k.gc), porsi_persen: pct(k.share), gc_per_agen_juta: jt(k.perAgent) })),
    };
    // Web search gagal tidak menggagalkan jawaban: AI tetap menjawab dari data kantor, alasannya ditampilkan.
    let sources: WebSource[] = [], web: string | null = null;
    if (fd.get("web") === "1" && searchConfigured()) {
      if (!r.office.kota) web = "Pencarian web dilewati: kota kantor belum diisi.";
      else {
        const kec = areaSums(ytdLines).filter((a) => a.kecamatan !== UNKNOWN_AREA && a.kecamatan !== UNKNOWN_KEC).map((a) => a.kecamatan);
        const query = webQuery(isPreset(preset) ? preset : "", free, r.office.kota, kec, year);
        try {
          sources = await searchWeb(query);
          web = sources.length ? `Dicari di web: "${query}"` : `Tidak ada hasil web untuk "${query}".`;
        } catch (e) {
          console.error("[rapor-ai] search", e instanceof Error ? e.message : e);
          web = "Pencarian web sedang tidak tersedia, jawaban hanya dari data kantor.";
        }
      }
    }
    const webPart = sources.length ? `\n\nHasil web (bukan data REMAX):\n${sourcesPrompt(sources)}` : "";
    const text = await askAi(SYSTEM, `Pertanyaan: ${question}\n\nData kantor:\n${JSON.stringify(data)}${webPart}`);
    return { ok: true, question: isPreset(preset) ? PRESETS[preset][0] : free, text, sources, web };
  } catch (e) {
    console.error("[rapor-ai]", e instanceof Error ? e.message : e);
    return { ok: false, message: e instanceof AiError ? e.message : AI_DOWN };
  }
}
