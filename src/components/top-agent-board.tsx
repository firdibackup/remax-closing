"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { BULAN } from "@/components/ui";
import { ChangeLabel, changeText } from "@/components/top-agent-change";
import { TopAgentHistory } from "@/components/top-agent-history";
import { RankTable, TABLE_FROM } from "@/components/top-agent-table";
import type { PublicAgent, TopAgentView } from "@/lib/top-agent/data";
import logo from "@/app/top-agent/logo.png";
import skyline from "@/app/top-agent/skyline.jpg";

// Halaman publik Top Agent, desain "Podium Skyline" (desktop 1280, HP 390): 1–5 panggung, 6–10 kartu foto, 11–100 tabel.
const WRAP = "mx-auto w-full max-w-[1152px]";
const bulanTahun = (m: { year: number; month: number }) => `${BULAN[m.month - 1]} ${m.year}`;

// Warna dari file desain per peringkat: latar, papan nama, aksen, angka besar, garis tepi.
const THEME: Record<number, { bg: string; plate: string; accent: string; num: string; border: string }> = {
  1: { bg: "linear-gradient(145deg,#16335f,#7e673d 33%,#24263e 67%,#0d1a31)", plate: "#111d36", accent: "#f3d4a0", num: "#ffe3ac", border: "#f3d7a8" },
  2: { bg: "linear-gradient(145deg,#20428f,#3d70be 33%,#193670 67%,#091b37)", plate: "#101e3a", accent: "#bbd7fe", num: "#c6dcfe", border: "rgb(187 210 248 / .55)" },
  3: { bg: "linear-gradient(145deg,#6d2345,#a84157 33%,#4c1f3e 67%,#19162e)", plate: "#25172e", accent: "#ffc1c7", num: "#ffd6db", border: "rgb(240 162 166 / .55)" },
  4: { bg: "linear-gradient(120deg,#15346c,#284b83 50%,#101f39)", plate: "#0f1d37", accent: "#aecfff", num: "#c5dcff", border: "rgb(187 210 248 / .55)" },
  5: { bg: "linear-gradient(120deg,#65334d,#452743 50%,#171b36)", plate: "#271d37", accent: "#f9bac5", num: "#ffd2d7", border: "rgb(240 162 166 / .55)" },
};
const GRID: CSSProperties = { backgroundImage: "linear-gradient(90deg,rgb(236 243 255/.14) 1px,transparent 1px),linear-gradient(rgb(236 243 255/.14) 1px,transparent 1px)", backgroundSize: "46px 62px", backgroundPosition: "-1px -1px" };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

type OpenFn = (a: PublicAgent) => void;

// Foto agen; kalau tidak ada atau gagal dimuat, diganti inisial.
function Photo({ agent, className, fallback }: { agent: PublicAgent; className: string; fallback: ReactNode }) {
  const [bad, setBad] = useState<string | null>(null);
  if (!agent.photo || bad === agent.photo) return fallback;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={agent.photo} src={agent.photo} alt={`Foto ${agent.name}`} className={className} decoding="async"
      ref={(el) => { if (el?.complete && !el.naturalWidth) setBad(agent.photo); }} onError={() => setBad(agent.photo)} />
  );
}

export function TopAgentBoard({ view }: { view: TopAgentView }) {
  const { agents, months } = view;
  const now = months.at(-1)!;
  const [open, setOpen] = useState<PublicAgent | null>(null);
  const mid = agents.slice(5, TABLE_FROM - 1);

  return (
    <main className="min-h-screen bg-[#f2f5fa] p-0! text-[#0c1b37] [color-scheme:light]">
      <div className="relative isolate overflow-hidden border-b-[3px] border-[#ea2947] bg-[#071426] pb-14 text-white">
        <div className="absolute inset-x-0 top-0 -z-10 h-[713px] lg:h-[805px]">
          <Image src={skyline} alt="" fill preload sizes="(max-width: 1023px) 1300px, 100vw" className="object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(rgb(7_20_38/.6),rgb(6_19_38/.25)_33%,rgb(6_19_38/.88)_67%,#071426)]" />
        </div>
        <header className="bg-[#061325]/85 px-5 lg:px-16">
          <div className={`${WRAP} flex h-[58px] items-center gap-3 lg:h-[70px] lg:gap-7`}>
            <Image src={logo} alt="RE/MAX" className="h-auto w-[79px] lg:w-[116px]" />
            <span className="border-l border-[#b6d0f0]/40 py-1 pl-3 text-[11px] font-semibold text-[#d9e6fa] lg:pl-7 lg:text-sm">Reporting Closing</span>
          </div>
        </header>
        <div className="border-t border-[#cddef3]/25 px-5 lg:px-16">
          <div className={WRAP}>
            <div className="flex flex-col gap-4 pt-7 lg:flex-row lg:items-end lg:justify-between lg:pt-8">
              <div>
                <p className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[.14em] text-[#eac790] lg:gap-3.5 lg:text-[13px] lg:tracking-[.2em]">
                  <span className="h-[3px] w-6 bg-[#ea2947] lg:w-9" aria-hidden />Peringkat nasional
                </p>
                <h1 className="mt-3 text-[52px] font-bold leading-[.98] tracking-[-.052em] lg:mt-2 lg:text-[77px] lg:leading-[1.1]">Top Agent <br className="lg:hidden" />Indonesia</h1>
                <p className="mt-2.5 text-base font-semibold text-[#d9e6fa] lg:mt-3 lg:text-xl">{bulanTahun(now)}</p>
              </div>
              <MonthPicker view={view} />
            </div>
            <Podium agents={agents.slice(0, 5)} month={BULAN[now.month - 1]} onOpen={setOpen} />
          </div>
        </div>
      </div>

      <div className="px-5 pb-16 pt-9 lg:px-16">
        <div className={WRAP}>
          {mid.length ? (
            <section aria-labelledby="judul-6">
              <h2 id="judul-6" className="border-b border-[#cfd9e8] pb-2 text-2xl font-bold tracking-[-.03em] lg:text-[29px]">Peringkat 6–{mid.at(-1)!.rank}</h2>
              <ul className="mt-3 grid gap-2.5 md:grid-cols-3 lg:grid-cols-5 lg:gap-4">
                {mid.map((a) => <MidCard key={a.rank} agent={a} onOpen={setOpen} />)}
              </ul>
            </section>
          ) : null}
          {agents.length >= TABLE_FROM ? <RankTable key={view.selected} agents={agents} onOpen={setOpen} /> : null}
        </div>
      </div>
      <footer className="border-t border-[#d3ddec] bg-[#e3eaf6] px-5 py-6 text-[13px] font-semibold text-[#3b5272] lg:px-16"><div className={WRAP}>RE/MAX Indonesia / Top Agent</div></footer>
      <TopAgentHistory agent={open} months={months} onClose={() => setOpen(null)} />
    </main>
  );
}

// Pil "Periode terkunci · Ganti bulan": <select> asli menutupi pil, jadi pemilih bawaan HP tetap dipakai.
function MonthPicker({ view }: { view: TopAgentView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="relative flex min-h-11 w-fit items-center gap-2.5 rounded-lg border border-[#b1cef1]/30 bg-[#243d5f]/80 px-4 text-[13px] font-semibold text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#f3d4a0] hover:bg-[#2c4970]" aria-busy={pending}>
      <span className={`h-[7px] w-[7px] rounded-full bg-[#eac790] ${pending ? "animate-pulse" : ""}`} aria-hidden />
      <span aria-hidden>Periode terkunci</span>
      <span className="border-l border-white/25 pl-2.5" aria-hidden>{pending ? "Memuat…" : "Ganti bulan"}</span>
      <svg viewBox="0 0 10 6" className="h-1.5 w-2.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M1 1l4 4 4-4" /></svg>
      <select aria-label="Pilih bulan peringkat" value={view.selected} disabled={pending} onChange={(e) => { const v = e.target.value; start(() => router.push(`/top-agent?bulan=${v}`, { scroll: false })); }}
        className="absolute inset-0 w-full cursor-pointer text-base text-black opacity-0">
        {view.options.map((m) => { const v = `${m.year}-${String(m.month).padStart(2, "0")}`; return <option key={v} value={v}>{bulanTahun(m)}</option>; })}
      </select>
    </div>
  );
}

const badgeOf = (a: PublicAgent) => a.streak ?? (a.change.kind === "tanpa" ? "Lihat riwayat" : changeText(a.change, true));

// Tombol menutupi seluruh kartu (after:inset-0): satu kartu = satu target sentuh.
function BadgeButton({ agent, onOpen, className, style }: { agent: PublicAgent; onOpen: OpenFn; className: string; style?: CSSProperties }) {
  return (
    <button type="button" onClick={() => onOpen(agent)} aria-label={`${badgeOf(agent)}, lihat riwayat peringkat ${agent.name}`} style={style}
      className={`cursor-pointer text-left after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current ${className}`}>
      {badgeOf(agent)} <span aria-hidden>›</span>
    </button>
  );
}

const PLACE: Record<number, string> = { 1: "col-span-2 h-[351px] lg:order-2 lg:col-span-1 lg:h-[506px]", 2: "lg:order-1 lg:h-[430px]", 3: "lg:order-3 lg:h-[410px]" };

function Podium({ agents, month, onOpen }: { agents: PublicAgent[]; month: string; onOpen: OpenFn }) {
  return (
    <div className="mx-auto mt-5 max-w-[620px] lg:max-w-none">
      <ol className="grid grid-cols-2 gap-x-2.5 gap-y-4 lg:grid-cols-[354fr_408fr_354fr] lg:items-end lg:gap-x-[19px]">
        {agents.slice(0, 3).map((a) => <PodiumCard key={a.rank} agent={a} month={month} onOpen={onOpen} className={PLACE[a.rank]} />)}
      </ol>
      <ol start={4} className="mt-4 grid grid-cols-2 gap-x-2.5 lg:mt-9 lg:gap-x-[22px]">
        {agents.slice(3).map((a) => <WideCard key={a.rank} agent={a} month={month} onOpen={onOpen} />)}
      </ol>
    </div>
  );
}

function Initials({ agent, className }: { agent: PublicAgent; className: string }) {
  const t = THEME[agent.rank];
  return (
    <span aria-hidden className={`absolute grid place-items-center rounded-full border font-bold tracking-[-.03em] ${className}`} style={{ borderColor: t.accent, color: t.num, background: `color-mix(in srgb, ${t.plate} 72%, transparent)` }}>{initials(agent.name)}</span>
  );
}

function PodiumCard({ agent, month, onOpen, className }: { agent: PublicAgent; month: string; onOpen: OpenFn; className: string }) {
  const t = THEME[agent.rank];
  const first = agent.rank === 1;
  return (
    <li className={`relative flex flex-col overflow-hidden rounded-[14px] transition-transform duration-200 hover:-translate-y-1 motion-reduce:transform-none lg:rounded-[18px] ${first ? "border-2" : "h-[240px] border"} ${className}`} style={{ borderColor: t.border, background: t.bg }}>
      <div className="relative min-h-0 flex-1" style={GRID}>
        <p className={`absolute left-[21px] top-[17px] z-10 text-[11px] font-bold uppercase tracking-[.11em] ${first ? "" : "max-lg:hidden"}`} style={{ color: t.accent }}>{first ? `Juara ${month}` : `Top Agent ${month}`}</p>
        <span className={`absolute font-bold leading-none ${first ? "left-3.5 top-9 text-[94px] tracking-[-.075em] lg:left-4 lg:top-12 lg:text-[148px]" : "left-2 top-3 text-[50px] tracking-[-.07em] lg:left-4 lg:top-10 lg:text-[124px]"}`} style={{ color: t.num }}>#{agent.rank}</span>
        <Photo agent={agent} className={`absolute bottom-0 object-cover object-top ${first ? "right-0 h-[94%] w-[75%] lg:-right-[8%]" : "-right-[13%] h-[90%] w-[86%] lg:-right-[11%] lg:h-[88%] lg:w-[78%]"}`}
          fallback={<Initials agent={agent} className={first ? "bottom-[14%] right-[9%] h-[150px] w-[150px] text-[54px] lg:h-[210px] lg:w-[210px] lg:text-[76px]" : "bottom-[12%] right-[9%] h-[88px] w-[88px] text-[32px] lg:h-[170px] lg:w-[170px] lg:text-[60px]"} />} />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[25px] lg:h-[54px]" style={{ background: `linear-gradient(transparent, ${t.plate})` }} />
      </div>
      <div className={`flex flex-col justify-center lg:min-h-[108px] lg:px-[21px] lg:py-3 ${first ? "min-h-[98px] border-t-[3px] px-4 py-2" : "min-h-[79px] border-t-2 px-2.5 py-2"}`} style={{ background: t.plate, borderColor: t.accent }}>
        <h3 className={`font-bold tracking-[-.03em] ${first ? "text-[27px] leading-8 lg:text-[33px] lg:leading-10" : "text-sm leading-[17px] lg:text-[27px] lg:leading-8"}`}>{agent.name}</h3>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className={`font-semibold text-[#d9e6fa] lg:text-sm ${first ? "text-xs" : "mt-0.5 text-[11px]"}`}>{agent.office}</p>
            {first ? <p className="mt-1.5 text-xs font-bold lg:mt-2" style={{ color: t.accent }}>{badgeOf(agent) === "Lihat riwayat" ? "Peringkat pertama" : badgeOf(agent)}</p>
              : <BadgeButton agent={agent} onOpen={onOpen} className="mt-1 block text-[11px] font-semibold lg:mt-2 lg:text-xs lg:font-bold" style={{ color: t.accent }} />}
          </div>
          {first ? (
            <button type="button" onClick={() => onOpen(agent)} aria-label={`Lihat riwayat peringkat ${agent.name}`}
              className="flex h-11 flex-none cursor-pointer items-center gap-4 rounded-lg bg-[#f5e5c9] px-3.5 text-[13px] font-bold text-[#101f39] after:absolute after:inset-0 hover:bg-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white">
              Lihat riwayat
              <svg viewBox="0 0 6 10" className="h-2.5 w-1.5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M1 1l4 4-4 4" /></svg>
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

// Peringkat 4–5: kartu mendatar di desktop, sama dengan 2–3 di HP.
function WideCard({ agent, month, onOpen }: { agent: PublicAgent; month: string; onOpen: OpenFn }) {
  const t = THEME[agent.rank];
  return (
    <>
      <PodiumCard agent={agent} month={month} onOpen={onOpen} className="lg:hidden" />
      <li className="relative hidden h-[202px] overflow-hidden rounded-[18px] border transition-transform duration-200 hover:-translate-y-1 motion-reduce:transform-none lg:block" style={{ borderColor: t.border, background: t.bg }}>
        <div className="absolute inset-0" style={GRID} />
        <Photo agent={agent} className="absolute bottom-0 right-0 h-[96%] w-[36%] object-cover object-top" fallback={<Initials agent={agent} className="right-8 top-[34px] h-[132px] w-[132px] text-[46px]" />} />
        <div className="relative flex h-full items-center pl-[21px] pr-[37%]">
          <span className="w-[104px] flex-none text-[78px] font-bold leading-none tracking-[-.06em]" style={{ color: t.num }}>#{agent.rank}</span>
          <div className="flex h-[145px] min-w-0 flex-col justify-center border-l-2 pl-[18px]" style={{ borderColor: t.accent }}>
            <h3 className="text-[27px] font-bold leading-8 tracking-[-.025em]">{agent.name}</h3>
            <p className="mt-1 text-[15px] font-semibold text-[#d9e6fa]">{agent.office}</p>
            <BadgeButton agent={agent} onOpen={onOpen} className="mt-3.5 w-fit rounded-md border border-[#b8cff2]/30 bg-[#07182a]/75 px-2.5 py-1.5 text-xs font-semibold" style={{ color: t.accent }} />
          </div>
        </div>
      </li>
    </>
  );
}

function MidCard({ agent, onOpen }: { agent: PublicAgent; onOpen: OpenFn }) {
  return (
    <li className="relative flex items-center gap-3 rounded-xl border border-[#dee5ef] bg-white p-2 transition-colors hover:border-[#9db8e6] md:items-stretch">
      <span className="relative h-[52px] w-[47px] flex-none overflow-hidden rounded-lg bg-[#dbe7f7] md:h-[114px] md:w-[75px]">
        <Photo agent={agent} className="h-full w-full object-cover object-top" fallback={<span aria-hidden className="grid h-full place-items-center text-lg font-bold text-[#144ab7] md:text-2xl">{initials(agent.name)}</span>} />
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-3 md:flex-col md:items-start md:justify-center md:gap-0">
        <span className="w-9 flex-none text-base font-bold text-[#144ab7] md:w-auto">#{agent.rank}</span>
        <div className="min-w-0 flex-1 md:mt-1.5 md:flex-none">
          <h3 className="text-[15px] font-bold leading-[1.15] tracking-[-.02em]">
            <button type="button" onClick={() => onOpen(agent)} aria-label={`Lihat riwayat peringkat ${agent.name}`} className="cursor-pointer text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[#144ab7]">{agent.name}</button>
          </h3>
          <p className="mt-1 text-[11.5px] text-[#3b5272]">{agent.office}</p>
        </div>
        <span className="flex-none pr-1 text-[11.5px] font-semibold md:mt-2"><ChangeLabel change={agent.change} /></span>
      </div>
    </li>
  );
}
