import Link from "next/link";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { NavForm } from "@/components/pending";
import { PrintButton } from "@/components/print-button";
import { BULAN, Card, Kpi, PageHeader, fmt, selectCls } from "@/components/ui";
import { loadYear, monthsOfYear } from "@/lib/closing/period-data";
import { fetchActiveLines } from "@/lib/supabase/fetch-lines";
import { loadMasters } from "@/lib/kantor/data";
import { kotaSums, NO_KOTA, officeSums } from "@/lib/kantor/rapor";

// Rapor Kantor: daftar kantor aktif dikelompokkan per kota (wilayah), Januari s.d. bulan laporan. Klik kantor → /kantor/<id>.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tahun?: string; bulan?: string }> };
const jt = (n: number) => `Rp${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
const pc = (x: number) => `${Math.round(x * 100)}%`;

export default async function KantorIndexPage({ searchParams }: Props) {
  const sp = await searchParams;
  const { periods, years, year } = await loadYear(sp.tahun);
  const lines = await fetchActiveLines(year);
  const months = monthsOfYear(periods, lines, year);
  const withData = [...new Set(lines.map((l) => l.periods?.month ?? 0))].filter(Boolean).sort((a, b) => a - b);
  const month = months.includes(Number(sp.bulan)) ? Number(sp.bulan) : (withData.at(-1) ?? months.at(-1) ?? 1);
  const ms = await loadMasters();
  const sums = officeSums(lines, ms.offices.filter((o) => /aktif/i.test(o.status)), month, ms.active);
  const kota = kotaSums(sums);
  const total = sums.reduce((a, s) => a + s.gc, 0);
  const label = `${BULAN[month - 1]} ${year}`;

  return (
    <main className="mx-auto max-w-[1400px] p-6">
      <PageHeader eyebrow="Laporan · business development" title="Rapor Kantor" desc={`Kantor aktif per kota, Januari s.d. ${label}. Klik nama kantor untuk rapornya.`} actions={<>
        <NavForm action="/kantor" className="flex flex-wrap gap-2">
          <AutoSubmitSelect name="tahun" defaultValue={String(year)} className={selectCls} aria-label="Tahun">{years.map((y) => <option key={y} value={y}>{y}</option>)}</AutoSubmitSelect>
          <AutoSubmitSelect name="bulan" defaultValue={String(month)} className={selectCls} aria-label="Bulan laporan">{months.map((x) => <option key={x} value={x}>{BULAN[x - 1]} {year}</option>)}</AutoSubmitSelect>
        </NavForm>
        <PrintButton />
      </>} />
      <div className="mb-4 kpi-grid grid gap-3">
        <Kpi label={`GC ${year}`} value={jt(total)} sub={`s.d. ${label}`} />
        <Kpi label="Kantor aktif" value={fmt(sums.length)} sub={`${sums.filter((s) => s.gc > 0).length} dengan GC`} />
        <Kpi label="Kota" value={fmt(kota.filter((k) => k.kota !== NO_KOTA).length)} sub={kota[0] ? `Terbesar ${kota[0].kota} (${pc(kota[0].share)})` : undefined} />
      </div>
      <div className="flex flex-col gap-4">
        {kota.map((k) => (
          <Card key={k.kota}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-2)] px-5 py-3">
              <h2 className="text-[16px] font-bold">{k.kota}</h2>
              <span className="text-[12.5px] text-[var(--muted)]">{k.offices} kantor · {jt(k.gc)} · {pc(k.share)} nasional · {k.active ? `${jt(k.perAgent)} per agen` : "agen aktif belum ada"}</span>
            </div>
            <div className="tw">
              <table className="t">
                <thead><tr><th>Kantor</th><th className="num">GC {year}</th><th className="num">GC {BULAN[month - 1]}</th><th className="num">Transaksi</th><th className="num">Agen aktif</th><th className="num">Porsi 2 agen teratas</th></tr></thead>
                <tbody>
                  {sums.filter((s) => (s.kota?.trim() || NO_KOTA) === k.kota).sort((a, b) => b.gc - a.gc).map((s) => (
                    <tr key={s.id}>
                      <td className="font-semibold"><Link href={`/kantor/${s.id}?tahun=${year}&bulan=${month}`}>{s.name}</Link></td>
                      <td className="num font-bold">{jt(s.gc)}</td><td className="num">{jt(s.monthGc)}</td><td className="num">{s.count}</td><td className="num">{s.active}</td>
                      <td className="num">{s.gc ? pc(s.top2Share) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>
    </main>
  );
}
