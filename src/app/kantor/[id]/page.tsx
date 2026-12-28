import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { NavForm } from "@/components/pending";
import { PrintButton } from "@/components/print-button";
import { RaporAi } from "@/components/rapor-ai";
import { AgentLink } from "@/components/agent-link";
import { MapsLink } from "@/components/master-drawers";
import { BULAN, Badge, Card, Kpi, PageHeader, Seg, btnCls, fmt, katLabel, rupiah, selectCls } from "@/components/ui";
import { loadYear, monthsOfYear } from "@/lib/closing/period-data";
import { loadContacts, pickPrimary } from "@/lib/closing/contacts";
import { waLink } from "@/lib/closing/phone";
import { aiConfigured, searchConfigured } from "@/lib/ai/ninerouter";
import { areaSums, UNKNOWN_AREA, UNKNOWN_KEC } from "@/lib/kantor/area";
import { loadRapor } from "@/lib/kantor/data";
import { agentLines, composition, kotaSums, median, monthly, officeSums, rankOf, type AgentState, type Split } from "@/lib/kantor/rapor";

// Rapor Kantor (rancangan A, Design Agent): ringkasan, tren, agen, closing bulan itu, asal GC, pembanding, wilayah (kota), analisis AI.
// Dibuka dari kartu kantor di Beranda. Satu halaman = satu kantor cabang. ?tahun=&bulan= (bulan laporan), ?agen=semua|bulan|belum.
export const dynamic = "force-dynamic";

// Tanya AI (server action di halaman ini) menunggu 9router sampai 60 detik.
export const maxDuration = 90;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tahun?: string; bulan?: string; agen?: string }> };

const UUID = /^[0-9a-f-]{36}$/i;
const jt = (n: number) => `Rp${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
const pc = (x: number) => `${Math.round(x * 100)}%`;
const STATE: Record<AgentState, [tone: "green" | "blue" | "amber" | "gray", text: string]> = {
  bulan_ini: ["green", "Closing bulan ini"], baru_baru_ini: ["blue", "Closing 3 bulan ini"], lama: ["amber", "Lama tidak closing"], belum: ["gray", "Belum closing"],
};

function Bars({ title, split, total }: { title: string; split: Split; total: number }) {
  const colors = ["var(--blue)", "var(--red)", "var(--faint)", "var(--line)"];
  return (
    <div>
      <div className="mb-1.5 text-[12.5px] font-semibold">{title}</div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-[var(--line-2)]">
        {split.map((s, i) => <i key={s.label} className="block h-full" style={{ width: `${total ? (s.count / total) * 100 : 0}%`, background: colors[i % colors.length] }} />)}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-[var(--muted)]">
        {split.map((s, i) => <span key={s.label} className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: colors[i % colors.length] }} />{s.label} {pc(total ? s.count / total : 0)}, {s.count} transaksi</span>)}
      </div>
    </div>
  );
}

export default async function RaporKantorPage({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const { periods, years, year } = await loadYear(sp.tahun);
  const [r, contacts] = await Promise.all([loadRapor(id, year), loadContacts()]);
  if (!r) notFound();
  const months = monthsOfYear(periods, r.lines, year);
  const month = months.includes(Number(sp.bulan)) ? Number(sp.bulan) : (r.monthsWithData.at(-1) ?? months.at(-1) ?? 1);
  const o = r.office;
  const m = monthly(r.mine);
  const ytdLines = r.mine.filter((l) => (l.periods?.month ?? 99) <= month);
  const agents = agentLines(r.mine, month, r.active.get(id) ?? [], r.byId);
  const sums = officeSums(r.lines, r.peers, month, r.active);
  const me = sums.find((s) => s.id === id)!;
  const rank = rankOf(sums, id);
  const withGc = sums.filter((s) => s.gc > 0);
  const kota = kotaSums(sums);
  const sameKota = o.kota ? sums.filter((s) => s.kota === o.kota).sort((a, b) => b.gc - a.gc) : [];
  const myKota = kota.find((k) => k.kota === o.kota);
  const comp = composition(ytdLines);
  const areas = areaSums(ytdLines);
  const areaRead = ytdLines.length - (areas.find((a) => a.kecamatan === UNKNOWN_AREA)?.count ?? 0);
  const cur = r.mine.filter((l) => l.periods?.month === month).sort((a, b) => (Number(b.komisi_gross) || 0) - (Number(a.komisi_gross) || 0));
  const gcMonth = m.gc[month - 1], prev = month > 1 ? m.gc[month - 2] : 0;
  const closed = agents.filter((a) => a.count > 0);
  const notYet = agents.filter((a) => a.state === "belum");
  const stale = agents.filter((a) => a.state === "lama");
  const agenTab = sp.agen === "bulan" || sp.agen === "belum" ? sp.agen : "semua";
  const agentView = agenTab === "bulan" ? agents.filter((a) => a.state === "bulan_ini") : agenTab === "belum" ? agents.filter((a) => a.state === "belum" || a.state === "lama") : agents;
  const max = Math.max(1, ...m.gc.slice(0, month));
  const contact = pickPrimary(contacts.get(id) ?? []);
  const q = (extra: Record<string, string>) => `/kantor/${id}?${new URLSearchParams({ tahun: String(year), bulan: String(month), ...extra })}`;
  const label = `${BULAN[month - 1]} ${year}`;

  // Bahan obrolan kunjungan: aturan sederhana dari angka di atas (bukan AI).
  const notes: { tone: "amber" | "green" | "red"; title: string; sub: string }[] = [];
  if (notYet.length) notes.push({ tone: "amber", title: `${notYet.length} dari ${me.active} agen aktif belum closing tahun ini`, sub: "Cek siapa yang masih aktif dan siapa yang butuh pendampingan." });
  if (stale.length) notes.push({ tone: "amber", title: `${stale.length} agen tidak closing 3 bulan terakhir`, sub: stale.slice(0, 3).map((a) => a.name).join(", ") + (stale.length > 3 ? ", dan lainnya" : "") });
  // Hanya kalau lebih terpusat dari kantor lain (nilai tengah nasional sudah tinggi, jadi 50% saja tidak istimewa).
  const med2 = median(withGc.map((s) => s.top2Share));
  if (me.gc && me.top2Share >= 0.5 && me.top2Share >= med2 + 0.1) notes.push({ tone: "red", title: `${pc(me.top2Share)} GC datang dari dua agen`, sub: `${closed.slice(0, 2).map((a) => a.name).join(" dan ")}. Nilai tengah kantor lain ${pc(med2)}.` });
  if (month > 1 && prev && gcMonth < prev * 0.7) notes.push({ tone: "red", title: `GC ${BULAN[month - 1]} turun ${pc(1 - gcMonth / prev)} dari ${BULAN[month - 2]}`, sub: `${jt(gcMonth)} dibanding ${jt(prev)}.` });
  if (month > 1 && prev && gcMonth > prev * 1.3) notes.push({ tone: "green", title: `GC ${BULAN[month - 1]} naik ${pc(gcMonth / prev - 1)} dari ${BULAN[month - 2]}`, sub: `${jt(gcMonth)} dibanding ${jt(prev)}.` });
  if (sameKota.length > 1) notes.push({ tone: "green", title: `Peringkat ${sameKota.findIndex((s) => s.id === id) + 1} dari ${sameKota.length} kantor di ${o.kota}`, sub: `Kota ini menyumbang ${pc(myKota?.share ?? 0)} GC nasional tahun ini.` });

  return (
    <main className="mx-auto max-w-[1400px] p-6">
      <div className="no-print mb-2 text-[12.5px] text-[var(--muted)]"><Link href="/kantor">Rapor Kantor</Link> / {o.cabang_name}</div>
      <PageHeader
        eyebrow={`Rapor kantor · ${label}`}
        title={o.cabang_name}
        desc={<span className="inline-flex flex-wrap items-center gap-2">{[o.kota ?? "Kota belum diisi", o.report_channel === "EXCEL" ? "Excel" : "Genius", katLabel(o.kategori), `data Januari s.d. ${label}`].join(" · ")}{o.maps_url ? <MapsLink url={o.maps_url} cabang={o.cabang_name} /> : null}</span>}
        actions={<>
          <NavForm action={`/kantor/${id}`} className="flex flex-wrap gap-2">
            <AutoSubmitSelect name="tahun" defaultValue={String(year)} className={selectCls} aria-label="Tahun">{years.map((y) => <option key={y} value={y}>{y}</option>)}</AutoSubmitSelect>
            <AutoSubmitSelect name="bulan" defaultValue={String(month)} className={selectCls} aria-label="Bulan laporan">{months.map((x) => <option key={x} value={x}>{BULAN[x - 1]} {year}</option>)}</AutoSubmitSelect>
          </NavForm>
          {contact?.phone ? <a href={waLink(contact.phone)} target="_blank" rel="noopener noreferrer" className={btnCls}>Hubungi kantor</a> : null}
          <PrintButton />
        </>}
      />

      <Card className="mb-4 p-5">
        <h2 className="mb-1 text-[15px] font-bold">Tanya AI</h2>
        <p className="mb-3 mt-0 text-[12.5px] text-[var(--muted)]">Lewat 9router. Ke AI hanya dikirim angka ringkasan kantor, jumlah per kecamatan, dan nama panggilan agen, tanpa Agent ID, alamat, atau kontak. Pencarian web hanya memakai nama kota, kecamatan, dan tahun. Batas 3 pertanyaan per menit.</p>
        <RaporAi office={id} year={year} month={month} enabled={aiConfigured()} web={searchConfigured()} />
      </Card>

      <div className="mb-4 kpi-grid grid gap-3">
        <Kpi label={`GC ${BULAN[month - 1]}`} value={jt(gcMonth)} sub={month > 1 ? `${BULAN[month - 2]} ${jt(prev)}` : undefined} />
        <Kpi label={`GC ${year}`} value={jt(me.gc)} sub={rank.rank ? `Peringkat ${rank.rank} dari ${rank.of} kantor` : "Belum ada GC"} />
        <Kpi label={`Transaksi ${year}`} value={fmt(me.count)} sub={`${m.count[month - 1]} di ${BULAN[month - 1]}`} />
        <Kpi label="Rata-rata GC" value={jt(me.avgTx)} sub="per transaksi" />
        <Kpi label="Agen produktif" value={`${m.agents[month - 1]} dari ${me.active}`} sub={`agen aktif, closing di ${BULAN[month - 1]}`} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-[15px] font-bold">GC per bulan</h2><span className="text-xs text-[var(--muted)]">juta rupiah, {year}</span></div>
          <svg viewBox={`0 0 ${month * 40} 160`} className="h-auto w-full" role="img" aria-label={`Grafik GC per bulan ${o.cabang_name} ${year}`}>
            {m.gc.slice(0, month).map((v, i) => {
              const h = Math.max(2, (v / max) * 110), on = i === month - 1;
              return (
                <g key={i}>
                  <title>{`${BULAN[i]}: ${rupiah(v)}, ${m.count[i]} transaksi`}</title>
                  <text x={i * 40 + 20} y={128 - h} fontSize={9} textAnchor="middle" style={{ fill: "var(--muted)" }}>{v ? (v / 1e6).toFixed(1) : ""}</text>
                  <rect x={i * 40 + 7} y={134 - h} width={26} height={h} rx={3} style={{ fill: on ? "var(--red)" : "var(--blue)" }} opacity={on ? 1 : 0.85} />
                  <text x={i * 40 + 20} y={150} fontSize={9.5} textAnchor="middle" style={{ fill: on ? "var(--red)" : "var(--muted)" }} fontWeight={on ? 700 : 500}>{BULAN[i].slice(0, 3)}</text>
                </g>
              );
            })}
          </svg>
          <p className="m-0 mt-2 text-[12.5px] text-[var(--muted)]"><b className="text-[var(--ink)]">{BULAN[month - 1]}:</b> {rupiah(gcMonth)} dari {m.count[month - 1]} transaksi, {m.agents[month - 1]} agen closing.</p>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-[15px] font-bold">Bahan obrolan kunjungan</h2>
          {notes.length ? (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {notes.map((n) => (
                <li key={n.title} className="flex gap-2.5">
                  <i aria-hidden className="mt-1.5 inline-block h-2 w-2 flex-none rounded-full" style={{ background: `var(--${n.tone === "green" ? "green" : n.tone === "red" ? "red" : "amber"})` }} />
                  <span><b className="block text-[13px]">{n.title}</b><span className="text-[12.5px] text-[var(--muted)]">{n.sub}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="m-0 text-[13px] text-[var(--muted)]">Belum ada catatan untuk bulan ini.</p>}
        </Card>
      </div>

      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-2)] px-5 py-4">
          <div><h2 className="text-[17px] font-bold">Agen</h2><div className="text-[12.5px] text-[var(--muted)]">Januari s.d. {label}. Agen aktif = penempatan terakhir di master.</div></div>
          <Seg items={[
            { href: q({}), label: `Semua ${agents.length}`, on: agenTab === "semua" },
            { href: q({ agen: "bulan" }), label: `${BULAN[month - 1]} ${agents.filter((a) => a.state === "bulan_ini").length}`, on: agenTab === "bulan" },
            { href: q({ agen: "belum" }), label: `Perlu perhatian ${notYet.length + stale.length}`, on: agenTab === "belum" },
          ]} />
        </div>
        <div className="tw tall">
          <table className="t">
            <thead><tr><th>Agen</th><th className="num">Transaksi</th><th className="num">GC {year}</th><th>Porsi GC kantor</th><th className="num">Rata-rata</th><th>Terakhir closing</th><th>Keterangan</th></tr></thead>
            <tbody>
              {agentView.map((a) => (
                <tr key={a.key}>
                  <td className="min-w-[150px]"><AgentLink id={a.agentId} name={a.name} year={year} /><div className="text-[11.5px] text-[var(--muted)]">{a.code ?? "ID belum cocok"}</div></td>
                  <td className="num">{a.count}</td>
                  <td className="num font-bold">{a.gc ? jt(a.gc) : "-"}</td>
                  <td className="min-w-[140px]"><div className="flex items-center gap-2"><div className="h-1.5 w-20 rounded-full bg-[var(--line-2)]"><div className="h-1.5 rounded-full bg-[var(--blue)]" style={{ width: `${a.share * 100}%` }} /></div><span className="text-[12px] text-[var(--muted)]">{a.gc ? pc(a.share) : ""}</span></div></td>
                  <td className="num">{a.count ? jt(a.avg) : "-"}</td>
                  <td>{a.last ? BULAN[a.last - 1] : "-"}</td>
                  <td><Badge tone={STATE[a.state][0]}>{STATE[a.state][1]}</Badge></td>
                </tr>
              ))}
              {agentView.length ? null : <tr><td colSpan={7} className="text-center text-[var(--muted)]">Tidak ada agen di daftar ini.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-2)] px-5 py-4">
          <h2 className="text-[17px] font-bold">Closing {label}</h2>
          <span className="text-[12.5px] text-[var(--muted)]">{cur.length} transaksi, {rupiah(gcMonth)}</span>
        </div>
        <div className="tw tall">
          <table className="t">
            <thead><tr><th>Properti</th><th>Jenis</th><th>Agen</th><th>Cara closing</th><th className="num">Nilai transaksi</th><th className="num">GC</th></tr></thead>
            <tbody>
              {cur.map((l) => (
                <tr key={l.id}>
                  <td className="min-w-[220px]">{l.alamat ?? "-"}</td>
                  <td className="whitespace-nowrap">{[(l.psr ?? "").toUpperCase() === "R" ? "Sewa" : l.psr ? "Jual" : "", l.res_comm?.toUpperCase().startsWith("COMM") ? "Komersial" : l.res_comm ? "Residensial" : ""].filter(Boolean).join(" · ") || "-"}</td>
                  <td className="min-w-[120px]"><AgentLink id={l.agent_id} name={l.ma_name} year={year} /></td>
                  <td>{[l.solo_cobroke?.trim(), l.kantor_cobroke].filter(Boolean).join(" · ") || "-"}</td>
                  <td className="num">{fmt(Number(l.nilai_transaksi) || 0)}</td>
                  <td className="num font-bold">{fmt(Number(l.komisi_gross) || 0)}</td>
                </tr>
              ))}
              {cur.length ? null : <tr><td colSpan={6} className="text-center text-[var(--muted)]">Belum ada closing di bulan ini.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between"><h2 className="text-[15px] font-bold">Asal GC {year}</h2><span className="text-xs text-[var(--muted)]">{ytdLines.length} transaksi</span></div>
          <Bars title="Jual atau sewa" split={comp.jualSewa} total={ytdLines.length} />
          <Bars title="Jenis properti" split={comp.resComm} total={ytdLines.length} />
          <Bars title="Cara closing" split={comp.soloCobroke} total={ytdLines.length} />
        </Card>
        <Card>
          <div className="flex items-center justify-between border-b border-[var(--line-2)] px-5 py-4"><h2 className="text-[15px] font-bold">Dibanding kantor lain</h2><span className="text-xs text-[var(--muted)]">{withGc.length} kantor dengan GC</span></div>
          <div className="tw"><table className="t">
            <thead><tr><th>Ukuran</th><th className="num">{o.cabang_name}</th><th className="num">Nilai tengah</th></tr></thead>
            <tbody>
              <tr><td>GC {year}</td><td className="num font-bold">{jt(me.gc)}</td><td className="num">{jt(median(withGc.map((s) => s.gc)))}</td></tr>
              <tr><td>GC per transaksi</td><td className="num font-bold">{jt(me.avgTx)}</td><td className="num">{jt(median(withGc.map((s) => s.avgTx)))}</td></tr>
              <tr><td>Agen produktif per bulan</td><td className="num font-bold">{me.productive.toLocaleString("id-ID", { maximumFractionDigits: 1 })}</td><td className="num">{median(withGc.map((s) => s.productive)).toLocaleString("id-ID", { maximumFractionDigits: 1 })}</td></tr>
              <tr><td>Porsi GC dua agen teratas</td><td className="num font-bold">{pc(me.top2Share)}</td><td className="num">{pc(median(withGc.map((s) => s.top2Share)))}</td></tr>
            </tbody>
          </table></div>
        </Card>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-[var(--line-2)] px-5 py-4">
            <h2 className="text-[15px] font-bold">Wilayah {o.kota ?? ""}</h2>
            <span className="text-xs text-[var(--muted)]">{myKota ? `${pc(myKota.share)} GC nasional` : "Kota belum diisi di Master"}</span>
          </div>
          {sameKota.length ? (
            <div className="tw"><table className="t">
              <thead><tr><th>Kantor di kota ini</th><th className="num">GC {year}</th><th className="num">Transaksi</th><th className="num">Agen aktif</th><th className="num">GC per agen</th></tr></thead>
              <tbody>
                {sameKota.map((s) => (
                  <tr key={s.id} className={s.id === id ? "font-bold" : undefined}>
                    <td>{s.id === id ? s.name : <Link href={`/kantor/${s.id}?tahun=${year}&bulan=${month}`}>{s.name}</Link>}</td>
                    <td className="num">{jt(s.gc)}</td><td className="num">{s.count}</td><td className="num">{s.active}</td><td className="num">{s.active ? jt(s.gc / s.active) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : <p className="m-0 p-5 text-[13px] text-[var(--muted)]">Isi kota kantor ini di <Link href={`/master?tab=kantor&open=${id}`}>Master Kantor</Link> supaya bisa dibandingkan dengan kantor sekota.</p>}
        </Card>
        <Card>
          <div className="flex items-center justify-between border-b border-[var(--line-2)] px-5 py-4"><h2 className="text-[15px] font-bold">GC per kota {year}</h2><Link href={`/kantor?tahun=${year}&bulan=${month}`} className="text-xs">Lihat semua kota</Link></div>
          <div className="tw"><table className="t">
            <thead><tr><th>Kota</th><th className="num">Kantor</th><th className="num">GC</th><th className="num">Porsi</th><th className="num">GC per agen</th></tr></thead>
            <tbody>
              {kota.slice(0, 8).map((k) => (
                <tr key={k.kota} className={k.kota === o.kota ? "font-bold" : undefined}>
                  <td>{k.kota}</td><td className="num">{k.offices}</td><td className="num">{jt(k.gc)}</td><td className="num">{pc(k.share)}</td><td className="num">{k.active ? jt(k.perAgent) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </Card>
      </div>

      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-2)] px-5 py-4">
          <div><h2 className="text-[15px] font-bold">Lokasi properti (perkiraan)</h2><div className="text-[12.5px] text-[var(--muted)]">Kecamatan ditebak dari teks alamat closing, bukan data resmi. Januari s.d. {label}.</div></div>
          <span className="text-xs text-[var(--muted)]">{areaRead} dari {ytdLines.length} alamat terbaca</span>
        </div>
        {areas.length ? (
          <div className="tw tall"><table className="t">
            <thead><tr><th>Kecamatan</th><th>Kota</th><th className="num">Transaksi</th><th className="num">Jual</th><th className="num">GC</th><th className="num">Porsi GC</th></tr></thead>
            <tbody>
              {areas.map((a) => (
                <tr key={`${a.kota}|${a.kecamatan}`} className={a.kecamatan === UNKNOWN_AREA ? "text-[var(--muted)]" : undefined}>
                  <td>{a.kecamatan === UNKNOWN_KEC ? "Kecamatan tidak terbaca" : a.kecamatan}</td><td>{a.kota || "-"}</td>
                  <td className="num">{a.count}</td><td className="num">{a.jual}</td><td className="num font-bold">{jt(a.gc)}</td><td className="num">{me.gc ? pc(a.gc / me.gc) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="m-0 p-5 text-[13px] text-[var(--muted)]">Belum ada closing tahun ini.</p>}
      </Card>

      <p className="text-[12px] text-[var(--muted)]">GC = total komisi. Transaksi = baris closing per agen; cobroke sesama kantor dihitung untuk tiap agen. Agen aktif dari master (penempatan terakhir), bukan direktori Genius.</p>
    </main>
  );
}
