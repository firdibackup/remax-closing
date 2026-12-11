"use client";

import { useMemo, useState } from "react";
import type { AgentOption } from "@/lib/llc/service";
import { AgentLink } from "@/components/agent-link";

// Cari & pilih agen dari semua agen master (nama, kode, atau kantor). Nilai dikirim lewat input tersembunyi `name`:
// "" = biarkan kosong, "none" = bukan agen sistem, selain itu id agen. Nama agen terpilih bisa diklik → panel detail agen
// (sama dengan nama MA di Laporan Bulanan). suggestions = saran agen yang namanya mirip (tampil saat kolom cari kosong);
// suggested = saran yang langsung terpilih (ditandai "saran"), admin tinggal cek atau Ganti.
const MAX_SHOWN = 30;

export function AgentPicker({ name, agents, label, year, suggestions = [], suggested = null }: {
  name: string; agents: AgentOption[]; label: string; year: number; suggestions?: AgentOption[]; suggested?: string | null;
}) {
  const [value, setValue] = useState(suggested ?? "");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const picked = value && value !== "none" ? agents.find((a) => a.id === value) : undefined;
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return suggestions;
    return agents.filter((a) => { const hay = `${a.name} ${a.code} ${a.induk}`.toLowerCase(); return words.every((w) => hay.includes(w)); }).slice(0, MAX_SHOWN);
  }, [agents, q, suggestions]);
  const showSuggest = !q.trim() && suggestions.length > 0;

  return (
    <div className="relative max-w-[380px]">
      <input type="hidden" name={name} value={value} />
      {value ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-[13px]">
          <span className="min-w-0 flex-1 truncate">
            {picked ? <><b><AgentLink id={picked.id} name={picked.name} year={year} /></b> <span className="text-[var(--muted)]">· {picked.code}{picked.induk ? ` · ${picked.induk}` : ""}</span>{value === suggested ? <span className="ml-1.5 rounded bg-[var(--blue-50)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--blue-ink)]" title="Dipilih otomatis karena namanya paling mirip; cek dulu">saran</span> : null}</> : <i>Bukan agen sistem (jangan tanya lagi)</i>}
          </span>
          <button type="button" className="text-[12px] font-semibold text-[var(--blue-ink)] underline" onClick={() => { setValue(""); setQ(""); }}>Ganti</button>
        </div>
      ) : (
        <>
          <input type="search" value={q} placeholder={suggestions.length ? `Cari… atau klik untuk ${suggestions.length} saran` : "Cari nama / kode agen / kantor…"} aria-label={label}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-[13px]"
            onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
          {open ? (
            <ul role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-[260px] overflow-auto rounded-lg border border-[var(--line)] bg-[var(--card)] p-1 shadow-lg">
              {showSuggest ? <li className="px-2 pb-1 pt-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-[var(--muted)]">Saran (nama mirip)</li> : null}
              {hits.map((a) => (
                <li key={a.id} role="option" aria-selected={false}>
                  <button type="button" className="w-full rounded px-2 py-1.5 text-left text-[13px] hover:bg-[var(--bg)]" onMouseDown={(e) => e.preventDefault()} onClick={() => { setValue(a.id); setOpen(false); }}>
                    <b>{a.name}</b> <span className="text-[var(--muted)]">· {a.code}{a.induk ? ` · ${a.induk}` : ""}{a.status === "resign" ? " · resign" : ""}</span>
                  </button>
                </li>
              ))}
              {hits.length || !q.trim() ? null : <li className="px-2 py-1.5 text-[12.5px] text-[var(--muted)]">Tidak ada agen “{q}”.</li>}
              <li className={hits.length ? "border-t border-[var(--line-2)]" : ""}>
                <button type="button" className="w-full rounded px-2 py-1.5 text-left text-[12.5px] text-[var(--muted)] hover:bg-[var(--bg)]" onMouseDown={(e) => e.preventDefault()} onClick={() => { setValue("none"); setOpen(false); }}>
                  Bukan agen sistem (jangan tanya lagi)
                </button>
              </li>
            </ul>
          ) : null}
        </>
      )}
    </div>
  );
}
