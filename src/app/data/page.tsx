import { SOURCES, fetchActiveLines, filterDataRows } from "@/lib/supabase/fetch-lines";
import { BULAN, Card, PageHeader, SourceBadge, btnCls, btnPriCls, rupiah, fmt, selectCls } from "@/components/ui";
import { DownloadButton, NavForm, NavSubmit } from "@/components/pending";
import { GoogleSheetButton } from "@/components/google-sheet-button";
import Link from "next/link";
import { AgentLink } from "@/components/agent-link";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { loadYear, monthsOfYear } from "@/lib/closing/period-data";
import { DATA_COLUMNS, parseSides, parseSort, sortDataRows } from "@/lib/closing/data-sort";
import { sidesOf } from "@/lib/closing/sides";

// Data Tahunan (sheet "<tahun>" di Master Data): baris komisi per transaksi satu tahun, filter bulan / office / cari. Tampilan v8.
export const dynamic = "force-dynamic";

const PAGE_ROWS = 100;
const n = (v: number | string) => fmt(Number(v) || 0);
// Highlight kolom oranye (warna header sheet 2026).
const SIDE_HEAD = { background: "var(--side-head)", color: "var(--side-ink)" };
const SIDE_CELL = { background: "var(--side-cell)" };
function SideCells({ r }: { r: Parameters<typeof sidesOf>[0] }) {
  const x = sidesOf(r);
  return <><td className="num" style={SIDE_CELL}>{x.unitListing}</td><td className="num" style={SIDE_CELL}>{n(x.komisiListing)}</td><td className="num" style={SIDE_CELL}>{x.unitSelling}</td><td className="num" style={SIDE_CELL}>{n(x.komisiSelling)}</td></>;
}

type Props = { searchParams: Promise<{ tahun?: string; bulan?: string; ind?: string; src?: string; q?: string; page?: string; sort?: string; dir?: string; sisi?: string }> };

export default async function DataPage({ searchParams }: Props) {
  const { tahun, bulan, ind, src, q, page, sort, dir, sisi } = await searchParams;
  const pageNo = Math.max(1, Number(page) || 1);
  const { periods, years, year } = await loadYear(tahun);
  const all = await fetchActiveLines(year);
  const months = monthsOfYear(periods, all, year);
  const month = months.includes(Number(bulan)) ? Number(bulan) : 0;
  const inds = [...new Set(all.map((r) => r.offices?.induk_name ?? ""))].filter(Boolean).sort();
  // Kolom oranye Unit/Komisi Listing & Selling (sheet 2026): tampil kecuali ?sisi=0; ikut ke ekspor.
  const sides = parseSides(sisi);
  const sorted = parseSort(sort, dir, sides);
  const cols = DATA_COLUMNS.filter((c) => sides || !c.side);
  const rows = sortDataRows(filterDataRows(all, { month, ind, src, q }), sorted);
  const total = rows.reduce((acc, r) => acc + (Number(r.komisi_gross) || 0), 0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_ROWS));
  const view = rows.slice((pageNo - 1) * PAGE_ROWS, pageNo * PAGE_ROWS);
  const base = { tahun: String(year), ...(month ? { bulan: String(month) } : {}), ...(ind ? { ind } : {}), ...(src ? { src } : {}), ...(q ? { q } : {}) };
  const params: Record<string, string> = { ...base, ...(sides ? {} : { sisi: "0" }) };
  // Toggle: urutan ikut dibawa, kecuali urutannya memakai kolom sisi yang akan disembunyikan.
  const sortsBySide = !!sorted && !!DATA_COLUMNS.find((c) => c.key === sorted.sort)?.side;
  const toggleHref = `/data?${new URLSearchParams({ ...base, ...(sides ? { sisi: "0" } : {}), ...(sorted && !(sides && sortsBySide) ? { sort: sorted.sort, dir: sorted.dir } : {}) })}`;
  const sortParams: Record<string, string> = sorted ? { sort: sorted.sort, dir: sorted.dir } : {};
  const link = (p: number) => `/data?${new URLSearchParams({ ...params, ...sortParams, page: String(p) })}`;
  // Ekspor mengikuti filter dan urutan yang sedang tampil.
  const exportHref = `/data/export?${new URLSearchParams({ ...params, ...sortParams })}`;
  const fullHref = `/data/export?${new URLSearchParams({ tahun: String(year), lengkap: "1", ...(sides ? {} : { sisi: "0" }) })}`;
  // Kirim ke Google Sheets: aktif kalau NEXT_PUBLIC_GOOGLE_CLIENT_ID (OAuth Client ID Google Cloud) sudah diisi di Vercel.
  const googleId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  return (
    <main className="mx-auto max-w-[1400px] p-6">
      <PageHeader eyebrow="Laporan · master" title={`Data ${year}`} desc={`Setara sheet “${year}” di Master Data. Baris hasil impor tidak punya Closing/Invoice ID; baris baru dari input Genius & Excel menyimpan Closing ID & Invoice ID.`} actions={<>
        <DownloadButton href={exportHref} className={btnCls} />
        {/* Satu file: data setahun urut bulan → kantor + sheet Top MA Closing & GC OFFICE (format "Reporting GC All Office"). */}
        <DownloadButton href={fullHref} className={btnPriCls}>Unduh laporan lengkap {year}</DownloadButton>
        {googleId ? <>
          <GoogleSheetButton href={exportHref} clientId={googleId} className={btnCls}>Data ini → Google Sheets</GoogleSheetButton>
          <GoogleSheetButton href={fullHref} clientId={googleId} className={btnCls}>Laporan lengkap → Google Sheets</GoogleSheetButton>
        </> : null}
      </>} />
      <Card className="mb-4 p-4">
        <NavForm action="/data" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[auto_1fr_1fr_1fr_2fr_auto]">
          {sorted ? <><input type="hidden" name="sort" value={sorted.sort} /><input type="hidden" name="dir" value={sorted.dir} /></> : null}
          {sides ? null : <input type="hidden" name="sisi" value="0" />}
          <AutoSubmitSelect name="tahun" defaultValue={String(year)} className={`${selectCls} w-full`} aria-label="Tahun">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </AutoSubmitSelect>
          <select name="bulan" defaultValue={String(month)} className={selectCls} aria-label="Bulan">
            <option value="0">Semua bulan {year}</option>
            {months.map((m) => <option key={m} value={m}>{BULAN[m - 1]}</option>)}
          </select>
          <select name="ind" defaultValue={ind ?? ""} className={selectCls} aria-label="Office induk">
            <option value="">Semua office</option>
            {inds.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select name="src" defaultValue={src ?? ""} className={selectCls} aria-label="Sumber">
            <option value="">Semua sumber</option>
            {SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input name="q" defaultValue={q ?? ""} placeholder="Cari MA, alamat, kantor, Closing/Invoice ID…" className={selectCls} />
          <NavSubmit className={btnPriCls}>Terapkan</NavSubmit>
        </NavForm>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--muted)]">
          <span>{fmt(rows.length)} baris · GC {rupiah(total)}</span>
          {/* Toggle kolom Unit/Komisi L/S; berlaku juga untuk Unduh .xlsx. */}
          <Link href={toggleHref} role="switch" aria-checked={sides} scroll={false}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-semibold text-[var(--ink)] no-underline hover:bg-[var(--bg)]">
            <span aria-hidden className={`relative h-[18px] w-8 rounded-full transition-colors ${sides ? "bg-[#F5A300]" : "bg-[var(--line)]"}`}>
              <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all ${sides ? "left-[16px]" : "left-[2px]"}`} />
            </span>
            Unit &amp; Komisi Listing/Selling: {sides ? "aktif" : "nonaktif"}
          </Link>
        </div>
      </Card>
      <Card>
        <div className="tw tall">
          <table className="t">
            <thead>
              <tr>
                {cols.map((c) => {
                  const on = sorted?.sort === c.key;
                  // Klik: naik → turun → urutan awal.
                  const next: Record<string, string> = !on ? { sort: c.key, dir: "asc" } : sorted.dir === "asc" ? { sort: c.key, dir: "desc" } : {};
                  return (
                    <th key={c.key} className={c.num ? "num" : undefined} style={c.side ? SIDE_HEAD : undefined} aria-sort={on ? (sorted.dir === "asc" ? "ascending" : "descending") : undefined}>
                      <Link href={`/data?${new URLSearchParams({ ...params, ...next })}`} scroll={false} title={on ? (sorted.dir === "asc" ? "Urut turun" : "Kembali ke urutan awal") : "Urut naik"}
                        className={`inline-flex items-center gap-1 no-underline ${on ? "text-[var(--ink)]" : "text-inherit hover:text-[var(--ink)]"}`}>
                        {c.label}<span aria-hidden className={on ? "" : "opacity-30"}>{on ? (sorted.dir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {view.map((r, i) => (
                <tr key={i}>
                  <td>{BULAN[(r.periods?.month ?? 1) - 1].toUpperCase()}</td>
                  <td>{r.offices?.induk_name}</td><td className="whitespace-nowrap">{r.offices?.cabang_name}</td>
                  <td className="whitespace-nowrap font-mono text-[12px]">{r.closing_code ?? "—"}</td><td className="whitespace-nowrap font-mono text-[12px]">{r.invoice_number ?? "—"}</td>
                  <td className="whitespace-nowrap">{r.bayar_via}</td><td className="num">{r.plafond_kpr == null ? "" : n(r.plafond_kpr)}</td><td>{r.res_comm}</td><td>{r.solo_cobroke}</td><td>{r.psr}</td><td>{r.lsl}</td>
                  {sides ? <SideCells r={r} /> : null}
                  <td className="min-w-[160px] font-medium"><AgentLink id={r.agent_id} name={r.ma_name} year={year} /></td>
                  <td className="num">{n(r.nilai_transaksi)}</td><td className="num font-bold">{n(r.komisi_gross)}</td>
                  <td className="num">{n(r.royalti)}</td><td className="num">{n(r.ppn_royalti)}</td><td className="num">{n(r.ssdf)}</td><td className="num">{n(r.ppn_ssdf)}</td>
                  <td className="num">{n(r.pph_royalti)}</td><td className="num">{n(r.pph_ssdf)}</td><td className="num">{n(r.ke_rmi)}</td><td className="num">{n(r.net_komisi)}</td>
                  <td className="min-w-[220px]">{r.alamat}</td><td>{r.kantor_cobroke}</td><td>{r.ma_cobroke}</td><td><SourceBadge source={r.source} /></td>
                </tr>
              ))}
              {!view.length && <tr><td colSpan={cols.length} className="p-10 text-center text-[var(--muted)]">Tidak ada baris.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--line-2)] px-4 py-3 text-[12.5px] text-[var(--muted)]">
          <span>Halaman {pageNo} dari {pages}</span>
          <div className="flex gap-2">
            {pageNo > 1 && <Link className={btnCls} href={link(pageNo - 1)}>← Sebelumnya</Link>}
            {pageNo < pages && <Link className={btnCls} href={link(pageNo + 1)}>Berikutnya →</Link>}
          </div>
        </div>
      </Card>
    </main>
  );
}
