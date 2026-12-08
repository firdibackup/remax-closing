import Link from "next/link";
import { PageHeader, Card, Kpi, btnCls, fmt } from "@/components/ui";
import { AgentReviewList } from "@/components/agent-review";
import { reviewAllAgents } from "@/lib/genius/agent-review";
import type { DiffField } from "@/lib/genius/agent-diff";

// Master → Cek ke Genius: semua agen master dibandingkan dengan akun Genius per kolom (nama, status, kantor, kode).
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ f?: string }> };
const TABS: [DiffField | "", string][] = [["", "Semua"], ["nama", "Nama"], ["genius", "Nama di Genius salah"], ["status", "Status"], ["kantor", "Kantor"], ["kode", "Agent ID"]];

export default async function CekGeniusPage({ searchParams }: Props) {
  const sp = await searchParams;
  const f = TABS.some(([k]) => k === sp.f) ? (sp.f as DiffField) : "";
  const { items, offices, geniusCount } = await reviewAllAgents();
  const count = (k: DiffField) => items.filter((it) => it.diffs.some((d) => d.field === k)).length;
  const view = f ? items.flatMap((it) => { const diffs = it.diffs.filter((d) => d.field === f); return diffs.length ? [{ ...it, diffs }] : []; }) : items;

  return (
    <main className="mx-auto max-w-[1100px] p-6">
      <PageHeader eyebrow="Master · Agen" title="Cek data agen ke Genius"
        desc={<>Agen master dibandingkan dengan akun Genius per kolom. Perbaiki master atau abaikan kalau master sudah benar. Data Genius tidak diubah; untuk kesalahan di Genius, kirim pesan ke admin kantor.</>}
        actions={<Link href="/master?tab=agen" className={btnCls}>← Master agen</Link>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Agen perlu ditinjau" value={fmt(items.length)} sub={`dari akun Genius: ${fmt(geniusCount)}`} />
        <Kpi label="Nama" value={fmt(count("nama") + count("genius"))} sub="beda / salah isi di Genius" />
        <Kpi label="Status" value={fmt(count("status"))} />
        <Kpi label="Kantor & Agent ID" value={fmt(count("kantor") + count("kode"))} />
      </div>
      <nav className="mb-3 flex flex-wrap gap-1.5 text-[13px]" aria-label="Filter kolom">
        {TABS.map(([k, l]) => {
          const n = k ? count(k) : items.length;
          return <Link key={k} href={k ? `/master/cek-genius?f=${k}` : "/master/cek-genius"} aria-current={f === k ? "page" : undefined}
            className={`rounded-lg border px-2.5 py-1 font-semibold ${f === k ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--card)]" : "border-[var(--line)] bg-[var(--card)] hover:bg-[var(--bg)]"}`}>{l} <span className="opacity-70">{n}</span></Link>;
        })}
      </nav>
      {view.length ? <AgentReviewList items={view} offices={offices} /> : <Card className="px-5 py-10 text-center text-[var(--muted)]">Tidak ada perbedaan{f ? " untuk kolom ini" : ""}. Master sudah sesuai Genius.</Card>}
    </main>
  );
}
