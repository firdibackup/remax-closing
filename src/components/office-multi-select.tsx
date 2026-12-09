"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_CABS } from "@/lib/closing/office-filter";

// Dropdown pilih beberapa kantor (checkbox name="cab", maksimal MAX_CABS) di dalam form GET <NavForm>.
// Kosong = semua kantor. Dikirim lewat tombol Filter di form yang sama. Beri key dari pilihan URL supaya reset saat navigasi.
export function OfficeMultiSelect({ options, selected, className = "" }: { options: string[]; selected: string[]; className?: string }) {
  const [picked, setPicked] = useState<string[]>(selected);
  const [find, setFind] = useState("");
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const full = picked.length >= MAX_CABS;
  const toggle = (c: string) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : full ? p : [...p, c]));
  const shown = options.filter((c) => c.toLowerCase().includes(find.trim().toLowerCase()));
  const summary = picked.length === 0 ? `Semua kantor (${options.length})` : picked.length === 1 ? picked[0] : `${picked.length} kantor dipilih`;

  return (
    <details ref={ref} className="relative">
      <summary className={`${className} flex min-w-[200px] cursor-pointer list-none items-center justify-between gap-2`} aria-label="Kantor">
        <span className="max-w-[260px] truncate">{summary}</span><span aria-hidden className="text-[var(--muted)]">▾</span>
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-[300px] rounded-lg border border-[var(--line)] bg-[var(--card)] p-2 shadow-lg">
        <div className="mb-2 flex items-center justify-between gap-2 px-1 text-[12px] text-[var(--muted)]">
          <span role="status">{picked.length}/{MAX_CABS} dipilih{full ? " · maksimal" : ""}</span>
          {picked.length ? <button type="button" className="font-semibold text-[var(--blue-ink)] underline" onClick={() => setPicked([])}>Semua kantor</button> : null}
        </div>
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Cari kantor…" aria-label="Cari kantor"
          className="mb-2 w-full rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-[13px]" />
        <ul className="max-h-[280px] overflow-auto">
          {shown.map((c) => {
            const on = picked.includes(c);
            return (
              <li key={c}>
                <label className={`flex items-center gap-2 rounded px-1.5 py-1 text-[13px] ${!on && full ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[var(--bg)]"}`}>
                  <input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(c)} />
                  {c}
                </label>
              </li>
            );
          })}
          {shown.length ? null : <li className="px-1.5 py-1 text-[12.5px] text-[var(--muted)]">Tidak ada kantor “{find}”.</li>}
        </ul>
      </div>
      {picked.map((c) => <input key={c} type="hidden" name="cab" value={c} />)}
    </details>
  );
}
