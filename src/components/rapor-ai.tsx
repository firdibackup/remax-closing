"use client";

import { Fragment, useActionState } from "react";
import { analyzeRapor, type AiResult } from "@/app/actions/rapor-ai";
import { CopyButton } from "@/components/copy-button";
import { useReportPending } from "@/components/pending";
import { PendingButton } from "@/components/spinner";
import { btnCls, btnPriCls, selectCls } from "@/components/ui";
import { parseAnswer } from "@/lib/ai/answer";
import type { WebSource } from "@/lib/ai/web";
import { PRESETS } from "@/lib/kantor/ai-presets";

// Tebal (**…**) dan sitasi [n] → elemen React. Teks AI tidak pernah dirender sebagai HTML.
function Inline({ text, sources }: { text: string; sources: WebSource[] }) {
  return text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
    const bold = /^\*\*(.+)\*\*$/.exec(part)?.[1];
    if (bold) return <b key={i} className="font-semibold text-[var(--ink)]">{bold}</b>;
    const n = Number(/^\[(\d+)\]$/.exec(part)?.[1]);
    const src = n ? sources[n - 1] : undefined;
    if (src) return <a key={i} href={src.url} target="_blank" rel="noopener noreferrer" title={src.title} className="ml-0.5 align-super text-[10.5px] font-bold text-[var(--blue)] no-underline">[{n}]</a>;
    return <Fragment key={i}>{part.replace(/\*\*/g, "")}</Fragment>;
  });
}

function Answer({ text, sources }: { text: string; sources: WebSource[] }) {
  return (
    <div className="flex flex-col gap-2 text-[13.5px] leading-relaxed">
      {parseAnswer(text).map((b, i) =>
        b.kind === "h" ? <h4 key={i} className={`m-0 text-[12px] font-bold uppercase tracking-wide text-[var(--muted)] ${i ? "mt-2" : ""}`}>{b.text}</h4>
        : b.kind === "p" ? <p key={i} className="m-0"><Inline text={b.text} sources={sources} /></p>
        : b.kind === "ul" ? <ul key={i} className="m-0 flex flex-col gap-1 pl-5">{b.items.map((x, j) => <li key={j}><Inline text={x} sources={sources} /></li>)}</ul>
        : <ol key={i} className="m-0 flex list-decimal flex-col gap-1 pl-5">{b.items.map((x, j) => <li key={j}><Inline text={x} sources={sources} /></li>)}</ol>,
      )}
    </div>
  );
}

const copyText = (text: string, sources: WebSource[]) =>
  sources.length ? `${text}\n\nSumber web:\n${sources.map((s, i) => `[${i + 1}] ${s.title} - ${s.url}`).join("\n")}` : text;

// Kolom ketik ditaruh dulu: Enter memakai tombol submit pertama (Tanya), bukan tombol siap pakai.
// Tanya AI (9router) di Rapor Kantor: pertanyaan siap pakai atau ketik sendiri, opsional ditambah web search. Jawaban hanya tampil di layar, tidak disimpan.
export function RaporAi({ office, year, month, enabled, web }: { office: string; year: number; month: number; enabled: boolean; web: boolean }) {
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
          <input id="tanya-ai" name="tanya" maxLength={300} placeholder="Ketik pertanyaan tentang kantor ini, atau pilih di bawah" className={`${selectCls} min-w-0 flex-1 basis-60`} />
          <PendingButton type="submit" pending={pending} pendingText="Menunggu AI…" className={btnPriCls}>Tanya</PendingButton>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(PRESETS).map(([key, [label]]) => (
            <PendingButton key={key} type="submit" name="preset" value={key} pending={pending} className={btnCls}>{label}</PendingButton>
          ))}
          {web ? (
            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[var(--muted)]">
              <input type="checkbox" name="web" value="1" defaultChecked className="h-4 w-4 accent-[var(--blue)]" />
              Cari juga di web (konteks pasar)
            </label>
          ) : null}
        </div>
      </form>
      <div aria-live="polite">
        {pending ? <p className="m-0 text-[13px] text-[var(--muted)]">AI sedang menyusun jawaban, biasanya 15 sampai 50 detik.</p> : state?.ok ? (
          <article className="rounded-[10px] border border-[var(--line)] bg-[var(--head)]">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-2)] px-4 py-3">
              <h3 className="m-0 text-[14px] font-bold">{state.question}</h3>
              <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--muted)]">
                {state.sources.length ? `Data kantor + ${state.sources.length} sumber web` : "Data kantor saja"}
              </span>
            </header>
            <div className="px-4 py-3"><Answer text={state.text} sources={state.sources} /></div>
            {state.sources.length ? (
              <section className="border-t border-[var(--line-2)] px-4 py-3">
                <h4 className="mb-2 mt-0 text-[12px] font-bold uppercase tracking-wide text-[var(--muted)]">Sumber web</h4>
                <ol className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
                  {state.sources.map((s, i) => (
                    <li key={s.url} className="min-w-0 rounded-[8px] border border-[var(--line-2)] p-2.5">
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="flex gap-1.5 text-[13px] font-semibold text-[var(--ink)]">
                        <span className="flex-none text-[var(--blue)]">[{i + 1}]</span><span className="line-clamp-2">{s.title}</span>
                      </a>
                      <div className="mt-0.5 text-[11.5px] text-[var(--muted)]">{s.host}{s.date ? ` · ${s.date}` : ""}</div>
                      {s.snippet ? <p className="m-0 mt-1 line-clamp-2 text-[12px] text-[var(--muted)]">{s.snippet}</p> : null}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            <footer className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-2)] px-4 py-3">
              <span className="text-[12px] text-[var(--muted)]">Tulisan AI, bukan angka resmi. Cek ulang sebelum dipakai.{state.web ? ` ${state.web}` : ""}</span>
              <CopyButton text={copyText(state.text, state.sources)} label="Salin teks" />
            </footer>
          </article>
        ) : state ? <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--red)]">{state.message}</p> : null}
      </div>
    </div>
  );
}
