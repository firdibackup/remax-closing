import { BULAN } from "@/components/ui";
import { loadYear } from "@/lib/closing/period-data";
import { posterMonth } from "@/lib/top-ma/format";
import { downloadPhoto } from "@/lib/top-ma/photos";
import { loadOfficePosterEntries } from "@/lib/top-office/data";
import { renderOfficePoster } from "@/lib/top-office/render";

// Gambar poster Top 5 Office.
//   ?tahun=YYYY (default tahun terakhir) &bulan=1..12 (wajib)
//   &office<peringkat> → nama kantor pengganti, mis. office1 (kosong = default dari master)
//   &format=png|jpg (default png) &w=<lebar pratinjau, px> &download=1 (unduh sebagai file)
export const dynamic = "force-dynamic";

const MAX_TEXT = 60;
const PREVIEW_MIN = 200;

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const month = Number(sp.get("bulan"));
  if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Bulan tidak valid.", { status: 400 });
  const format = sp.get("format") === "jpg" ? "jpg" : "png";
  const w = Number(sp.get("w")) || 0;
  const width = w >= PREVIEW_MIN ? Math.floor(w) : undefined;

  const { year } = await loadYear(sp.get("tahun") ?? undefined);
  const { entries } = await loadOfficePosterEntries(year, month);
  if (!entries.length) return new Response("Belum ada office closing di bulan ini.", { status: 404 });
  const slots = await Promise.all(entries.map(async (e) => ({
    office: (sp.get(`office${e.rank}`) ?? "").trim().slice(0, MAX_TEXT) || e.office,
    photo: e.photo.path ? await downloadPhoto(e.photo.path) : null,
  })));

  const img = await renderOfficePoster({ month: posterMonth(month, year), slots }, { format, width });
  const filename = `Top 5 Office ${BULAN[month - 1]} ${year}.${format}`;
  const headers: Record<string, string> = { "Content-Type": format === "jpg" ? "image/jpeg" : "image/png", "Cache-Control": "private, no-store" };
  if (sp.get("download")) headers["Content-Disposition"] = `attachment; filename="${filename.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
  return new Response(new Uint8Array(img), { headers });
}
