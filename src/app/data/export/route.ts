import { BULAN } from "@/components/ui";
import { fetchActiveLines, filterDataRows } from "@/lib/supabase/fetch-lines";
import { dataYearWorkbook, fullReportWorkbook, xlsxResponse } from "@/lib/closing/xlsx";
import { loadYear } from "@/lib/closing/period-data";
import { byMonthOffice, parseSides, parseSort, sortDataRows } from "@/lib/closing/data-sort";

// Ekspor Data Tahunan (.xlsx, kolom sheet "<tahun>" di Master Data), filter, urutan (?sort=&dir=) & kolom Unit/Komisi L/S (?sisi=0 = tanpa) sama dengan halaman.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const month = Number(sp.get("bulan")) || 0;
  if (!Number.isInteger(month) || month < 0 || month > 12) return new Response("Bulan tidak valid.", { status: 400 });
  const { year } = await loadYear(sp.get("tahun") ?? undefined);
  // ?lengkap=1: laporan lengkap satu tahun (semua baris, urut bulan → kantor) + sheet Top MA Closing & GC OFFICE.
  if (sp.get("lengkap") === "1") {
    const all = byMonthOffice(await fetchActiveLines(year));
    const last = Math.max(0, ...all.map((r) => r.periods?.month ?? 0));
    const name = `Reporting GC All Office${last ? ` - ${BULAN[last - 1]}` : ""} ${year}.xlsx`;
    return xlsxResponse(fullReportWorkbook(all, year, { sides: parseSides(sp.get("sisi")) }), name);
  }
  const filtered = filterDataRows(await fetchActiveLines(year), { month, ind: sp.get("ind") || undefined, src: sp.get("src") || undefined, q: sp.get("q") || undefined });
  const sides = parseSides(sp.get("sisi"));
  const rows = sortDataRows(filtered, parseSort(sp.get("sort"), sp.get("dir"), sides));
  return xlsxResponse(dataYearWorkbook(rows, year, { sides }), `Data ${year}${month ? ` - ${BULAN[month - 1]}` : ""}.xlsx`);
}
