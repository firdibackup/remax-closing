"use client";

import { useActionState } from "react";
import { analyzeRapor, type AiResult } from "@/app/actions/rapor-ai";
import { CopyButton } from "@/components/copy-button";
import { useReportPending } from "@/components/pending";
import { PendingButton } from "@/components/spinner";
import { btnCls, btnPriCls } from "@/components/ui";

// Tombol analisis AI (9router) di Rapor Kantor. Hasil hanya tampil di layar, tidak disimpan.
export function RaporAi({ office, year, month, kota, enabled }: { office: string; year: number; month: number; kota: string | null; enabled: boolean }) {
  const [state, action, pending] = useActionState<AiResult, FormData>(analyzeRapor, null);
  useReportPending(pending);
  if (!enabled) return <p className="m-0 text-[13px] text-[var(--muted)]">Analisis AI belum aktif: NINEROUTER_BASE_URL, NINEROUTER_API_KEY, dan NINEROUTER_MODEL belum diisi di server.</p>;
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="no-print flex flex-wrap gap-2">
        <input type="hidden" name="office" value={office} />
        <input type="hidden" name="tahun" value={year} />
        <input type="hidden" name="bulan" value={month} />
        <PendingButton type="submit" name="mode" value="kantor" pending={pending} pendingText="Menganalisis…" className={btnPriCls}>Bahan kunjungan</PendingButton>
        <PendingButton type="submit" name="mode" value="wilayah" pending={pending} disabled={!kota} title={kota ? undefined : "Isi kota kantor di Master dulu"} className={btnCls}>Riset wilayah {kota ?? ""}</PendingButton>
      </form>
      <div aria-live="polite">
        {state?.ok ? (
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--head)] p-4">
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
