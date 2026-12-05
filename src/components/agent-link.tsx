"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AgentPeek } from "@/app/agen/[id]/route";
import { Spinner } from "@/components/spinner";
import { Badge, fmt, fmtDate } from "@/components/ui";

// Nama MA di tabel laporan → panel detail agen di halaman yang sama (tanpa pindah halaman): riwayat kantor,
// transaksi per kantor & transaksi terakhir di tahun laporan. Edit / pindah kantor tetap di Master (link di panel).
// Tanpa agent_id / tampilan finance: teks biasa.
export function AgentLink({ id, name, year, plain }: { id: string | null; name: string | null; year: number; plain?: boolean }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!id || plain) return <>{name}</>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Lihat detail & riwayat agen"
        className="text-left font-medium text-[var(--ink)] underline decoration-[var(--line)] underline-offset-2 hover:decoration-[var(--blue)]">
        {name}
      </button>
      {open ? createPortal(<AgentPanel id={id} year={year} onClose={close} />, document.body) : null}
    </>
  );
}

function AgentPanel({ id, year, onClose }: { id: string; year: number; onClose: () => void }) {
  const [data, setData] = useState<AgentPeek | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`/agen/${id}?tahun=${year}`).then(async (r) => {
      const j = await r.json();
      if (!live) return;
      if (!r.ok) setErr(j.error ?? "Gagal memuat agen."); else setData(j as AgentPeek);
    }).catch(() => live && setErr("Gagal memuat agen."));
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { live = false; window.removeEventListener("keydown", onKey); };
  }, [id, year, onClose]);
  const last = data?.history.at(-1);
  return (
    <div className="no-print fixed inset-0 z-50">
      <button type="button" aria-label="Tutup detail agen" onClick={onClose} className="absolute inset-0 bg-[rgba(15,20,25,.35)]" />
      <aside role="dialog" aria-modal="true" aria-label="Detail agen"
        className="absolute inset-y-0 right-0 flex w-[min(460px,100%)] flex-col bg-[var(--card)] text-[var(--ink)] shadow-[-20px_0_60px_rgba(0,0,0,.15)]">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold uppercase tracking-[.08em] text-[var(--red)]">{data?.code || (data ? "Tanpa Agent ID" : "Agen")}</div>
            <h2 className="truncate font-display text-[20px] font-extrabold">{data?.name ?? "Memuat…"}</h2>
            {data ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone={data.role === "franchise_owner" ? "red" : "blue"}>{data.role === "franchise_owner" ? "Franchise Owner" : "Agent Property"}</Badge>
                <Badge tone={/aktif/i.test(data.status) ? "green" : "gray"}>{data.status}</Badge>
                {data.history.length > 1 ? <Badge tone="blue">⇄ Pindahan</Badge> : null}
              </div>
            ) : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg px-2 py-1 text-[var(--muted)] hover:bg-[var(--bg)]">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 text-[13.5px]">
          {err ? <div role="alert" className="text-[var(--red)]">{err}</div> : !data ? (
            <div className="flex items-center gap-2 text-[var(--muted)]"><Spinner />Memuat detail agen…</div>
          ) : (
            <div className="flex flex-col gap-5">
              <table className="t">
                <tbody>
                  <tr><td className="w-[130px] text-[var(--muted)]">Nama panggilan</td><td>{data.nick}</td></tr>
                  <tr><td className="text-[var(--muted)]">Nama lain (file)</td><td>{data.aliases.length ? data.aliases.join(", ") : "—"}</td></tr>
                  <tr><td className="text-[var(--muted)]">Kantor saat ini</td><td className="font-semibold">{last?.office ?? "—"}</td></tr>
                </tbody>
              </table>
              <section>
                <h3 className="mb-2 font-display text-[15px] font-bold">Riwayat kantor</h3>
                <ol className="ml-1.5 border-l-2 border-[var(--line)] pl-4">
                  {[...data.history].reverse().map((h, i) => (
                    <li key={`${h.office}-${h.start}`} className="relative pb-3">
                      <span className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 ${i === 0 ? "border-[var(--blue)] bg-[var(--blue)]" : "border-[var(--faint)] bg-[var(--card)]"}`} />
                      <b>{h.office}</b>{i === 0 ? <span className="ml-1.5"><Badge tone="green">sekarang</Badge></span> : null}
                      <div className="text-[12.5px] text-[var(--muted)]">{fmtDate(h.start)} — {h.end ? fmtDate(h.end) : "sekarang"}{h.alasan && h.alasan !== "awal" ? ` · ${h.alasan}` : ""}</div>
                    </li>
                  ))}
                </ol>
              </section>
              <section>
                <h3 className="mb-2 font-display text-[15px] font-bold">Transaksi per kantor · {data.year}</h3>
                {data.perOffice.length ? (
                  <table className="t">
                    <thead><tr><th>Kantor</th><th className="num">Transaksi</th><th className="num">GC</th></tr></thead>
                    <tbody>{data.perOffice.map((o) => <tr key={o.office}><td>{o.office}</td><td className="num">{o.n}</td><td className="num">{fmt(o.gc)}</td></tr>)}</tbody>
                  </table>
                ) : <span className="text-[var(--muted)]">Belum ada transaksi di {data.year}.</span>}
              </section>
              <section>
                <h3 className="mb-2 font-display text-[15px] font-bold">Transaksi terakhir · {data.year}</h3>
                {data.recent.map((l, i) => (
                  <div key={i} className="flex justify-between gap-2.5 border-b border-[var(--line-2)] py-1.5 text-[13px]">
                    <span className="min-w-0"><b>{l.periode}</b> · {l.office}{l.lsl ? ` · ${l.lsl}` : ""}
                      <span className="block truncate text-[11.5px] text-[var(--muted)]">{[l.alamat, l.tanggal ? fmtDate(l.tanggal) : null, l.closing].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="tabular-nums">{fmt(l.gc)}</span>
                  </div>
                ))}
              </section>
            </div>
          )}
        </div>
        <div className="border-t border-[var(--line)] px-5 py-3 text-[12.5px]">
          <Link href={`/master?tab=agen&open=${id}`} className="font-semibold text-[var(--blue)]">Buka di Master (edit / pindah kantor) →</Link>
        </div>
      </aside>
    </div>
  );
}
