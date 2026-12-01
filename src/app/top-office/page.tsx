import Link from "next/link";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { NavForm } from "@/components/pending";
import { PrintButton } from "@/components/print-button";
import { BULAN, Badge, Card, Kpi, PageHeader, btnCls, btnPriCls, fmt, rupiah, selectCls } from "@/components/ui";
import { loadYear, monthsOfYear } from "@/lib/closing/period-data";
import { loadOfficeRanking } from "@/lib/top-office/data";

// Top Office: peringkat office induk berdasarkan GC (Σ Total Komisi) per bulan atau YTD (?tahun=&bulan=).
// Poster Top 5 Office per bulan di /top-office/poster.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tahun?: string; bulan?: string }> };

export default async function TopOfficePage({ searchParams }: Props) {
  const sp = await searchParams;
  const { periods, years, year } = await loadYear(sp.tahun);
  const asked = Number(sp.bulan) || 0;
  const first = await loadOfficeRanking(year, asked);
  const months = monthsOfYear(periods, first.monthsWithData.map((m) => ({ periods: { month: m } })), year);
  const month = months.includes(asked) ? asked : 0;
  const ranked = month === asked ? first.ranked : (await loadOfficeRanking(year, month)).ranked;
  const total = ranked.reduce((a, r) => a + r.gc, 0);
  const max = ranked[0]?.gc || 1;
  const posterLabel = "Poster Top 5 Office";
  const posterOff = !month ? "Pilih satu bulan dulu" : !ranked.length ? "Belum ada closing di bulan ini" : null;
  const posterHref = `/top-office/poster?${new URLSearchParams({ tahun: String(year), bulan: String(month) })}`;

  return (
    <main className="mx-auto max-w-6xl p-6">
      <PageHeader eyebrow="Laporan · rekap" title={`Top Office ${year}`} desc="Peringkat office induk berdasarkan GC (Σ Total Komisi semua cabang) per bulan atau YTD." actions={<>
        {posterOff ? <span role="link" aria-disabled="true" tabIndex={0} className={`${btnCls} cursor-not-allowed opacity-50`} title={posterOff} aria-label={`${posterLabel} (${posterOff})`}>{posterLabel}</span>
          : <Link href={posterHref} className={btnPriCls}>{posterLabel}</Link>}
        <PrintButton />
      </>} />
      <div className="no-print mb-4 flex flex-wrap items-center gap-2.5">
        <NavForm action="/top-office" className="flex flex-wrap gap-2.5">
          <AutoSubmitSelect name="tahun" defaultValue={String(year)} className={selectCls} aria-label="Tahun">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </AutoSubmitSelect>
          <AutoSubmitSelect name="bulan" defaultValue={String(month)} className={selectCls} aria-label="Bulan">
            <option value="0">YTD {year}</option>
            {months.map((m) => <option key={m} value={m}>{BULAN[m - 1]} {year}</option>)}
          </AutoSubmitSelect>
        </NavForm>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Kpi label="Office closing" value={fmt(ranked.length)} />
        <Kpi label="Total GC" value={rupiah(total)} />
        <Kpi label="Office teratas" value={<span className="text-[19px]">{ranked[0]?.induk ?? "—"}</span>} sub={ranked[0] ? rupiah(ranked[0].gc) : ""} />
      </div>
      <Card>
        {ranked.length ? (
          <div className="tw tall">
            <table className="t">
              <thead><tr><th className="num">No</th><th>Office</th><th className="num">Transaksi</th><th className="num">Total GC</th><th className="num">Porsi</th><th className="hidden md:table-cell" aria-label="Grafik" /></tr></thead>
              <tbody>
                {ranked.map((r, i) => (
                  <tr key={r.induk}>
                    <td className="num text-[var(--muted)]">{i < 5 ? <Badge tone={i === 0 ? "red" : "blue"}>{i + 1}</Badge> : i + 1}</td>
                    <td className="whitespace-nowrap font-semibold">
                      <Link href={`/data?${new URLSearchParams({ tahun: String(year), ind: r.induk })}`} className="text-[var(--ink)] no-underline hover:underline">{r.induk}</Link>
                    </td>
                    <td className="num">{r.count}</td>
                    <td className="num font-bold">{fmt(r.gc)}</td>
                    <td className="num text-[var(--muted)]">{total ? `${((r.gc / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "–"}</td>
                    <td className="hidden w-[28%] md:table-cell">
                      <div className="mt-1.5 h-1.5 rounded-full bg-[var(--line-2)]"><div className={`h-1.5 rounded-full ${i === 0 ? "bg-[var(--red)]" : "bg-[var(--blue)]"}`} style={{ width: `${Math.max(1, (r.gc / max) * 100)}%` }} /></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="p-10 text-center text-[var(--muted)]"><b className="block text-[var(--ink)]">Belum ada data</b>Periode ini belum ada closing.</div>}
      </Card>
    </main>
  );
}
