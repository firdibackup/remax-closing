"use client";

import { useEffect, useRef } from "react";
import { BULAN } from "@/components/ui";
import { changeText } from "@/components/top-agent-change";
import type { PublicAgent, TopAgentView } from "@/lib/top-agent/data";

type Props = { agent: PublicAgent | null; months: TopAgentView["months"]; onClose: () => void };

// Dialog "Riwayat peringkat": posisi agen di tiap bulan (bukan akumulasi). Lembar bawah di HP, kotak di tengah di layar besar.
export function TopAgentHistory({ agent, months, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (agent && !ref.current?.open) ref.current?.showModal();
  }, [agent]);
  const first = months[0], last = months.at(-1)!;
  const until = `${BULAN[last.month - 1]} ${last.year}`;
  const range = months.length === 1 ? until : `${BULAN[first.month - 1]}${first.year === last.year ? "" : ` ${first.year}`}–${until}`;

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-labelledby="riwayat-judul"
      className="m-auto w-full max-w-[610px] rounded-[18px] border border-[#d7e0ee] bg-[#f9fbff] p-0 text-[#0c1b37] backdrop:bg-[#071426]/70 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none">
      {agent ? (
        <div className="px-5 pb-6 pt-6 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="riwayat-judul" className="text-[25px] font-bold leading-tight tracking-[-.03em] sm:text-[29px]">Riwayat peringkat</h2>
              <p className="mt-1.5 text-[15px] text-[#3b5272]">{agent.name} · {agent.office}</p>
            </div>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Tutup riwayat" className="grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-lg bg-[#eef3fa] hover:bg-[#e1e9f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#144ab7]">
              <svg viewBox="0 0 14 14" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><path d="M1 1l12 12M13 1L1 13" /></svg>
            </button>
          </div>
          <dl className="mt-4 grid grid-cols-2 border-t border-[#cfd9e8] pt-3">
            <div className="min-w-0 px-3.5">
              <dt className="text-[11px] font-bold uppercase tracking-[.05em] text-[#3b5272]">Nama di laporan</dt>
              <dd className="mt-1 text-[15px] font-semibold leading-snug wrap-anywhere">{agent.reported}</dd>
            </div>
            <div className="px-3.5">
              <dt className="text-[11px] font-bold uppercase tracking-[.05em] text-[#3b5272]">ID agent</dt>
              <dd className="mt-1 text-[15px] font-semibold leading-snug">{agent.code ?? "—"}</dd>
            </div>
          </dl>
          <dl className="mt-3.5 grid grid-cols-2 rounded-lg bg-[#e8f0ff] py-3">
            <div className="px-3.5">
              <dt className="text-[11px] font-bold uppercase tracking-[.05em] text-[#3b5272]">Posisi {BULAN[last.month - 1]}</dt>
              <dd className="mt-1 text-2xl font-bold">#{agent.rank}</dd>
            </div>
            <div className="border-l border-[#c9d8ef] px-3.5">
              <dt className="text-[11px] font-bold uppercase tracking-[.05em] text-[#3b5272]">{agent.streak ? "Streak posisi" : "Vs bulan lalu"}</dt>
              <dd className="mt-1 text-lg font-bold leading-8 text-[#144ab7]">{agent.streak ?? changeText(agent.change, true)}</dd>
            </div>
          </dl>
          <h3 className="mt-6 text-[17px] font-bold">Peringkat per bulan</h3>
          <Chart width={546} history={agent.history} months={months} className="hidden sm:block" />
          <Chart width={350} history={agent.history} months={months} className="sm:hidden" />
          <ol className="sr-only">
            {agent.history.map((r, i) => <li key={i}>{BULAN[months[i].month - 1]} {months[i].year}: {r ? `peringkat ${r}` : "di luar 100 besar"}</li>)}
          </ol>
          <p className="mt-3 border-t border-[#cfd9e8] pt-3 text-[12.5px] leading-[1.5] text-[#3b5272]">
            {range} · Periode terkunci<br />Posisi dihitung dari closing tiap bulan, bukan akumulasi.{agent.history.includes(null) ? " Bulan tanpa titik = di luar 100 besar." : ""}
          </p>
        </div>
      ) : null}
    </dialog>
  );
}

const H = 214;
const PAD = { left: 40, right: 16, top: 24, bottom: 42 };
const STEPS = [1, 2, 5, 10, 20, 25];

function Chart({ width, history, months, className }: { width: number; history: (number | null)[]; months: TopAgentView["months"]; className: string }) {
  const worst = Math.max(5, ...history.map((r) => r ?? 0));
  const step = STEPS.find((s) => worst / s <= 5) ?? 25;
  // Garis bantu di #1 lalu kelipatan step (mis. 1, 5, 10, 15).
  const ticks = [1];
  for (let t = step === 1 ? 2 : step; ticks.at(-1)! < worst; t += step) ticks.push(t);
  const bottom = ticks.at(-1)!;
  const x = (i: number) => PAD.left + 14 + (history.length === 1 ? 0.5 : i / (history.length - 1)) * (width - PAD.left - PAD.right - 28);
  const y = (r: number) => PAD.top + ((r - 1) / (bottom - 1)) * (H - PAD.top - PAD.bottom);
  return (
    <svg viewBox={`0 0 ${width} ${H}`} className={`mt-2 w-full ${className}`} aria-hidden>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 1 ? "#b9c9e0" : "#dde5f0"} />
          <text x={0} y={y(t) + 4} fontSize={11} fontWeight={600} fill="#3b5272">#{t}</text>
        </g>
      ))}
      {history.map((r, i) => {
        const prev = history[i - 1];
        return r && prev ? <line key={i} x1={x(i - 1)} y1={y(prev)} x2={x(i)} y2={y(r)} stroke="#144ab7" strokeWidth={2.6} strokeLinecap="round" /> : null;
      })}
      {history.map((r, i) => {
        const now = i === history.length - 1;
        // Titik terendah: label di bawah titik, supaya tidak menimpa garis.
        const low = r && [history[i - 1], history[i + 1]].some((n) => n && n < r) && ![history[i - 1], history[i + 1]].some((n) => n && n > r);
        return (
          <g key={i}>
            {r ? (
              <>
                <circle cx={x(i)} cy={y(r)} r={4.2} fill={now ? "#c8203a" : "#fff"} stroke={now ? "#c8203a" : "#144ab7"} strokeWidth={1.8} />
                <text x={x(i)} y={y(r) + (low ? 17 : -9)} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={now ? "#c8203a" : "#0c1b37"} stroke="#f9fbff" strokeWidth={3} paintOrder="stroke">#{r}</text>
              </>
            ) : null}
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={10.5} fontWeight={now ? 700 : 600} fill="#3b5272">{BULAN[months[i].month - 1].slice(0, 3)}</text>
          </g>
        );
      })}
    </svg>
  );
}
