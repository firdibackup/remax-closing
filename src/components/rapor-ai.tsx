"use client";

import { useActionState } from "react";
import { analyzeRapor, type AiResult } from "@/app/actions/rapor-ai";
import { CopyButton } from "@/components/copy-button";
import { useReportPending } from "@/components/pending";
import { PendingButton } from "@/components/spinner";
import { btnCls, btnPriCls, selectCls } from "@/components/ui";
import { PRESETS } from "@/lib/kantor/ai-presets";

// Kolom ketik ditaruh dulu: Enter memakai tombol submit pertama (Tanya), bukan tombol siap pakai.
// Tanya AI (9router) di Rapor Kantor: pertanyaan siap pakai atau ketik sendiri. Jawaban hanya tampil di layar, tidak disimpan.
export function RaporAi({ office, year, month, enabled }: { office: string; year: number; month: number; enabled: boolean }) {
  const [state, action, pending] = useActionState<AiResult, FormData>(analyzeRapor, null);
  useReportPending(pending);
  if (!enabled) return <p className="m-0 text-[13px] text-[var(--muted)]">Tanya AI belum aktif: NINEROUTER_BASE_URL, NINEROUTER_API_KEY, dan NINEROUTER_MODEL belum diisi di server.</p>;
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="no-print flex flex-col gap-2">
        <input type="hidden" name="office" value={office} />
        <input type="hidden" name="tahun" value={year} />
        <input type="hidden" name="bulan" value={month} />
        <div className="flex flex-wrap gap-2">
          <label htmlFor="tanya-ai" className="sr-only">Pertanyaan untuk AI</label>
          <input id="tanya-ai" name="tanya" maxLength={300} placeholder="Atau ketik pertanyaan sendiri tentang kantor ini" className={`${selectCls} min-w-0 flex-1 basis-60`} />
          <PendingButton type="submit" pending={pending} pendingText="Menunggu AI…" className={btnPriCls}>Tanya</PendingButton>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(PRESETS).map(([key, [label]]) => (
            <PendingButton key={key} type="submit" name="preset" value={key} pending={pending} className={btnCls}>{label}</PendingButton>
          ))}
        </div>
      </form>
      <div aria-live="polite">
        {pending ? <p className="m-0 text-[13px] text-[var(--muted)]">AI sedang menyusun jawaban, biasanya 15 sampai 40 detik.</p> : state?.ok ? (
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--head)] p-4">
            <div className="mb-2 text-[12.5px] font-semibold text-[var(--muted)]">{state.question}</div>
            <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{state.text}</div>
            <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-2)] pt-3">
              <span className="text-[12px] text-[var(--muted)]">Tulisan AI, bukan angka resmi. Cek ulang sebelum dipakai.</span>
              <CopyButton text={state.text} label="Salin teks" />
            </div>
          </div>
        ) : state ? <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--red)]">{state.message}</p> : null}
      </div>
    </div>
  );
}
