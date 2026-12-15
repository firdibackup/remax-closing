"use client";

import { useState } from "react";
import { ChangeLabel } from "@/components/top-agent-change";
import type { PublicAgent } from "@/lib/top-agent/data";

export const TABLE_FROM = 11;
const PER_PAGE = 10;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Nomor halaman: awal, sekitar halaman aktif, dan akhir (1 2 3 … 9).
function pageList(page: number, last: number): (number | "gap")[] {
  const from = Math.max(1, Math.min(page - 1, last - 2));
  const nums = [...new Set([1, from, from + 1, from + 2, last])].filter((n) => n <= last).sort((a, b) => a - b);
  return nums.flatMap((n, i) => (i && n - nums[i - 1] > 1 ? ["gap" as const, n] : [n]));
}

// Tabel peringkat 11–100 dengan pencarian dan 10 baris per halaman.
export function RankTable({ agents, onOpen }: { agents: PublicAgent[]; onOpen: (a: PublicAgent) => void }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const needle = norm(q);
  // Pencarian mencakup semua peringkat (termasuk 1–10); nomor peringkat nasionalnya tetap.
  const rows = needle ? agents.filter((a) => `${norm(a.name)} ${norm(a.office)}`.includes(needle)) : agents.slice(TABLE_FROM - 1);
  const last = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const view = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const total = agents.length;
  const btn = "grid h-9 min-w-9 place-items-center rounded-md border px-2 text-[13px] font-semibold enabled:cursor-pointer disabled:text-[#9aa8bc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#144ab7] max-sm:h-10";
  const idle = "border-[#dee5ef] bg-white enabled:hover:border-[#9db8e6]";
  return (
    <section aria-labelledby="judul-11" className="mt-11 lg:mt-14">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h2 id="judul-11" className="text-2xl font-bold tracking-[-.03em] lg:text-[29px]">{needle ? "Hasil pencarian" : `Peringkat ${TABLE_FROM}–${total}`}</h2>
        <label className="relative block md:w-[326px]">
          <span className="sr-only">Cari nama atau kantor</span>
          <svg viewBox="0 0 18 18" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#536781]" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" aria-hidden><circle cx="7" cy="7" r="5.5" /><path d="M11.2 11.2 16.5 16.5" /></svg>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Cari nama atau kantor" className="h-11 w-full rounded-lg border border-[#dee5ef] bg-white pl-10 pr-3 text-base text-[#0c1b37] placeholder:text-[#536781] focus-visible:outline-2 focus-visible:outline-[#144ab7] md:text-sm" />
        </label>
      </div>
      <table className="mt-5 w-full table-fixed border-collapse text-left">
        <thead className="bg-[#e9eff8] text-[11px] uppercase tracking-[.04em] text-[#3b5272]">
          <tr className="[&>th]:h-[38px] [&>th]:font-bold">
            <th scope="col" className="w-[60px] pl-3 md:w-[11.4%] md:pl-5"><span className="md:hidden">#</span><span className="max-md:hidden">Peringkat</span></th>
            <th scope="col" className="md:w-[36%]"><span className="md:hidden">Agen & kantor</span><span className="max-md:hidden">Nama agen</span></th>
            <th scope="col" className="max-md:hidden">Kantor</th>
            <th scope="col" className="w-[92px] pr-3 text-right md:w-[21%] md:text-left"><span className="md:hidden">Posisi</span><span className="max-md:hidden">Perubahan posisi</span></th>
            <th scope="col" className="w-10 max-md:hidden"><span className="sr-only">Riwayat</span></th>
          </tr>
        </thead>
        <tbody>
          {view.map((a) => (
            // Klik di mana pun pada baris membuka riwayat; keyboard lewat tombol nama (kliknya naik ke baris).
            <tr key={a.rank} onClick={() => onOpen(a)} className="group h-[59px] cursor-pointer border-b border-[#dbe3ee] bg-white even:bg-[#f5f8fc] hover:bg-[#e8f0ff] md:h-[54px]">
              <td className="pl-3 text-[15px] font-bold md:pl-5">#{a.rank}</td>
              <td className="py-2 pr-3">
                <button type="button" aria-label={`Lihat riwayat peringkat ${a.name}`} className="cursor-pointer text-left text-[15px] font-bold leading-tight group-hover:text-[#144ab7] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#144ab7]">{a.name}</button>
                <span className="mt-0.5 block text-xs text-[#3b5272] md:hidden">{a.office}</span>
              </td>
              <td className="pr-3 text-[15px] text-[#3b5272] max-md:hidden">{a.office}</td>
              <td className="pr-3 text-right text-[13px] font-medium md:text-left md:text-sm"><ChangeLabel change={a.change} /></td>
              <td className="pr-4 text-right text-[#5f7595] group-hover:text-[#144ab7] max-md:hidden" aria-hidden>›</td>
            </tr>
          ))}
        </tbody>
      </table>
      {view.length ? null : <p className="border-b border-[#dbe3ee] bg-white px-5 py-8 text-center text-sm text-[#3b5272]">Tidak ada agen atau kantor “{q.trim()}” di {total} besar bulan ini.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-[#3b5272]" aria-live="polite">
          {needle ? `${rows.length} agen ditemukan` : <><span className="max-sm:hidden">Menampilkan peringkat </span>{view[0]?.rank}–{view.at(-1)?.rank} dari {total}</>}
        </p>
        {last > 1 ? (
          <nav aria-label="Halaman peringkat" className="flex gap-1">
            <button type="button" className={`${btn} ${idle}`} disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Halaman sebelumnya">‹</button>
            {pageList(page, last).map((n, i) => n === "gap" ? <span key={`g${i}`} className="grid w-5 place-items-center text-[13px]" aria-hidden>…</span>
              : <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === page ? "page" : undefined} aria-label={`Halaman ${n}`} className={`${btn} ${n === page ? "border-[#144ab7] bg-[#144ab7] text-white" : idle}`}>{n}</button>)}
            <button type="button" className={`${btn} ${idle}`} disabled={page === last} onClick={() => setPage(page + 1)} aria-label="Halaman berikutnya">›</button>
          </nav>
        ) : null}
      </div>
    </section>
  );
}
