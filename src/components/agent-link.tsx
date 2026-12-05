import Link from "next/link";

// Nama MA di tabel laporan → detail agen (Master: riwayat kantor, transaksi per kantor & terakhir) di tab baru,
// supaya laporan yang sedang dibuka tidak hilang. Tanpa agent_id / tampilan finance: teks biasa.
export function AgentLink({ id, name, plain }: { id: string | null; name: string | null; plain?: boolean }) {
  if (!id || plain) return <>{name}</>;
  return (
    <Link href={`/master?tab=agen&open=${id}`} target="_blank" rel="noopener" prefetch={false}
      title="Buka detail & riwayat agen di tab baru" className="text-[var(--ink)] underline decoration-[var(--line)] underline-offset-2 hover:decoration-[var(--blue)]">
      {name}
    </Link>
  );
}
