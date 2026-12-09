import { BULAN } from "@/components/ui";
import { fetchActiveLines } from "@/lib/supabase/fetch-lines";
import { loadYear } from "@/lib/closing/period-data";
import { laporanWorkbook, xlsxResponse } from "@/lib/closing/xlsx";
import { byOfficeClosing } from "@/lib/closing/data-sort";
import { cabsLabel, parseCabs } from "@/lib/closing/office-filter";

// Ekspor Laporan Bulanan (.xlsx, format template Perhitungan Komisi; sheet 3,5% dan 9%).
// &src=excel|genius|import → hanya baris sumber itu (dipakai tombol Download di "Upload tersimpan").
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const month = Number(sp.get("bulan"));
  if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Bulan tidak valid.", { status: 400 });
  // ?cab=A&cab=B… → beberapa kantor (maksimal 5), sama dengan filter di halaman.
  const cabSel = parseCabs(sp.getAll("cab"));
  const cab = cabSel.length ? cabsLabel(cabSel) : undefined;
  const src = sp.get("src") || undefined;
  const { year } = await loadYear(sp.get("tahun") ?? undefined);
  const rows = (await fetchActiveLines(year)).filter((r) => r.periods?.month === month && (!cabSel.length || cabSel.includes(r.offices?.cabang_name ?? "")) && (!src || r.source === src));
  return xlsxResponse(laporanWorkbook(byOfficeClosing(rows), { month, year, cab }), `${src === "excel" ? "Upload Excel" : "Laporan Closing"} ${cab ?? "ALL Office"} - ${BULAN[month - 1]} ${year}.xlsx`);
}
