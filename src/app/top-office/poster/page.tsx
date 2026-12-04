import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadYear } from "@/lib/closing/period-data";
import { loadOfficePosterEntries } from "@/lib/top-office/data";
import { OfficePosterEditor } from "@/components/top-office-poster";
import { BULAN } from "@/components/ui";

// Poster Top 5 Office (halaman penuh): /top-office/poster?tahun=&bulan=. Isi dimuat di <Suspense> karena foto BO bisa diambil dari Genius dulu.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tahun?: string; bulan?: string }> };

export default async function TopOfficePosterPage({ searchParams }: Props) {
  const sp = await searchParams;
  const month = Number(sp.bulan);
  const { year } = await loadYear(sp.tahun);
  if (!Number.isInteger(month) || month < 1 || month > 12) redirect(`/top-office?tahun=${year}`);
  const label = `${BULAN[month - 1]} ${year}`;
  return (
    <main className="mx-auto max-w-[1400px] p-6">
      <Link href={`/top-office?${new URLSearchParams({ tahun: String(year), bulan: String(month) })}`} className="no-print mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--muted)] no-underline hover:text-[var(--ink)]">
        ← Kembali ke Top Office
      </Link>
      <div className="mb-5">
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-[.08em] text-[var(--red)]">Top Office · poster</div>
        <h1 className="font-display text-[clamp(24px,2.6vw,32px)] font-extrabold leading-tight tracking-tight">Poster Top 5 Office — {label}</h1>
      </div>
      <Suspense fallback={<div role="status" aria-label="Memuat poster" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4"><div className="sk aspect-[7219/3748] w-full" /><p className="mt-2 text-[12.5px] text-[var(--muted)]">Menyiapkan data &amp; foto… pertama kali bisa beberapa detik karena foto diambil dari Genius.</p></div>}>
        <Body year={year} month={month} label={label} />
      </Suspense>
    </main>
  );
}

async function Body({ year, month, label }: { year: number; month: number; label: string }) {
  const { entries, geniusErrors } = await loadOfficePosterEntries(year, month);
  return (
    <div className="flex flex-col gap-4">
      {geniusErrors.length ? <div role="status" className="rounded-[10px] bg-[var(--amber-50)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--amber-ink)]">Genius tidak bisa dihubungi untuk sebagian foto; muat ulang halaman nanti.</div> : null}
      {entries.length ? <OfficePosterEditor entries={entries} filters={{ tahun: String(year), bulan: String(month) }} label={label} />
        : <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-10 text-center text-[var(--muted)]"><b className="block text-[var(--ink)]">Belum ada data</b>Belum ada office closing di {label}.</div>}
    </div>
  );
}
