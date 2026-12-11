"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { deleteLlcSaved, runLlc } from "@/app/actions/llc";
import type { LlcResult, LlcSaved } from "@/lib/llc/service";
import { ActionDialog } from "@/components/action-dialog";
import { AgentPicker } from "@/components/agent-picker";
import { AgentLink } from "@/components/agent-link";
import { PendingButton } from "@/components/spinner";
import { BULAN, Badge, Card, Kpi, btnCls, btnPriCls, fmtWib, rupiah, selectCls } from "@/components/ui";

// Laporan REMAX LLC: pilih CSV → sistem mengisi COMMISSIONAMOUNT, LISTING, LISTINGAMOUNT, SALE, SALEAMOUNT → unduh CSV/XLSX.
// Hanya associate yang tertera di template yang diisi; tidak ada baris yang ditambahkan.
// File dibaca di browser dan dikirim sebagai teks. Setelah berhasil diisi, file aslinya disimpan di "Upload tersimpan"
// (satu per periode) dan bisa dibuka lagi; membuka mengisi ulang dengan data closing terbaru.

type Ok = NonNullable<LlcResult>;

export function LlcForm({ saved }: { saved: LlcSaved[] }) {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [state, action, pending] = useActionState(runLlc, null);
  const submit = (extra?: FormData, key?: string) => {
    const fd = extra ?? new FormData();
    const useKey = key ?? (file ? null : openKey);
    if (useKey) fd.set("saved_key", useKey);
    else if (file) { fd.set("csv", file.text); fd.set("file_name", file.name); }
    else return;
    startTransition(() => action(fd));
  };
  const openSaved = (key: string) => { setFile(null); setOpenKey(key); submit(undefined, key); };

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] font-semibold">
            File YTDStatUpload (.csv) dari REMAX LLC
            <input type="file" accept=".csv,text/csv" className={`${selectCls} font-normal`} disabled={pending}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                setOpenKey(null);
                setFile(f ? { name: f.name, text: await f.text() } : null);
              }} />
          </label>
          <PendingButton type="button" pending={pending} pendingText="Mengisi…" disabled={!file || pending} className={`${btnPriCls} disabled:opacity-50`} onClick={() => submit()}>
            Isi dari data closing
          </PendingButton>
        </div>
        <p className="mt-2 text-[12.5px] text-[var(--muted)]">
          Hanya associate yang tertera di template yang diisi (tidak ada baris ditambah), per RES/COMM, YTD Januari s.d. bulan di file, GC dari kantor yang tertulis di baris itu.
          LS dibagi dua ke Listing &amp; Sale; jumlah transaksi RES tidak menghitung sewa. File yang berhasil diisi otomatis tersimpan di bawah.
        </p>
      </Card>

      <Card>
        <div className="flex items-center justify-between border-b border-[var(--line-2)] px-5 py-3.5">
          <h3 className="font-display text-[15px] font-bold">Upload tersimpan</h3>
          <span className="text-[12.5px] text-[var(--muted)]">Satu file per periode; upload baru di periode yang sama menggantikan.</span>
        </div>
        {saved.length ? (
          <div className="tw">
            <table className="t">
              <thead><tr><th>Periode</th><th>File</th><th className="num">Terisi</th><th>Disimpan</th><th /></tr></thead>
              <tbody>
                {saved.map((x) => {
                  const active = state?.ok && state.savedKey === x.key;
                  return (
                    <tr key={x.key}>
                      <td className="whitespace-nowrap font-semibold">{BULAN[x.month - 1]} {x.year}{active ? <span className="ml-1.5"><Badge tone="blue">dibuka</Badge></span> : null}</td>
                      <td className="text-[12.5px] text-[var(--muted)]">{x.fileName}</td>
                      <td className="num">{x.filled} / {x.rows}</td>
                      <td className="whitespace-nowrap text-[12.5px] text-[var(--muted)]">{fmtWib(x.savedAt)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" disabled={pending} onClick={() => openSaved(x.key)} className={`${btnCls} !px-2.5 !py-1 !text-[12.5px] disabled:opacity-50`}>
                            {pending && openKey === x.key ? "Membuka…" : "Buka"}
                          </button>
                          <ActionDialog label={<span className="text-[var(--red)]">Hapus</span>} triggerClass={`${btnCls} !px-2.5 !py-1 !text-[12.5px]`}
                            title={`${BULAN[x.month - 1]} ${x.year}`} eyebrow="Hapus file LLC tersimpan" action={deleteLlcSaved} submit="Hapus" danger>
                            <input type="hidden" name="key" value={x.key} />
                            <p className="text-[13.5px] text-[var(--ink-2)]">File <b>{x.fileName}</b> dihapus dari Upload tersimpan. Data closing dan pencocokan agen tidak terpengaruh.</p>
                          </ActionDialog>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="px-5 py-6 text-center text-[13px] text-[var(--muted)]">Belum ada file tersimpan. Upload file YTDStatUpload di atas.</div>}
      </Card>

      {state && !state.ok ? <div role="alert" className="rounded-[10px] bg-[var(--red-50)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--red)]">{state.message}</div> : null}
      {state?.ok ? <Result r={state} pending={pending} onChoices={(fd) => submit(fd)} /> : null}
    </div>
  );
}
function Result({ r, pending, onChoices }: { r: Ok; pending: boolean; onChoices: (fd: FormData) => void }) {
  const [q, setQ] = useState("");
  const [allAssoc, setAllAssoc] = useState(false);
  const rows = useMemo(() => (r.filled ?? []).filter((x) => !q || `${x.office} ${x.associate} ${x.agent}`.toLowerCase().includes(q.toLowerCase())), [r.filled, q]);
  const save = (blob: Blob, ext: string) => {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: `${r.fileName ?? "YTDStatUpload - terisi"}.${ext}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const downloadCsv = () => save(new Blob([r.csv ?? ""], { type: "text/csv;charset=utf-8" }), "csv");
  const downloadXlsx = () => save(new Blob([Uint8Array.from(atob(r.xlsx ?? ""), (c) => c.charCodeAt(0))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "xlsx");
  const likely = (r.needAssocs ?? []).filter((x) => x.likely || x.suggestions.length);
  const byId = useMemo(() => new Map((r.agentList ?? []).map((a) => [a.id, a])), [r.agentList]);
  const shownAssocs = allAssoc ? r.needAssocs ?? [] : likely;
  const needs = (r.needOffices?.length ?? 0) + likely.length;
  const hasNeeds = (r.needOffices?.length ?? 0) + (r.needAssocs?.length ?? 0) > 0;
  const dl = <><button type="button" className={btnPriCls} onClick={downloadCsv}>Download CSV</button><button type="button" className={btnCls} onClick={downloadXlsx} disabled={!r.xlsx}>Download XLSX</button></>;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Periode" value={`${BULAN[(r.month ?? 1) - 1]} ${r.year}`} sub="YTD dari Januari" />
        <Kpi label="Baris terisi" value={`${r.filled?.length ?? 0} / ${r.rows}`} sub={`${r.associates} associate di file`} />
        <Kpi label="Associate cocok" value={`${r.matched ?? 0} / ${r.associates}`} sub={needs ? `${needs} perlu dicek` : "tidak ada yang perlu dicek"} />
        <Kpi label="GC masuk file" value={rupiah(r.totals?.file ?? 0)} sub="hanya associate di template" />
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="text-[13.5px]"><b>{r.message}</b>{needs ? <span className="text-[var(--muted)]"> Ada associate di template yang belum cocok; cek di bawah, lalu unduh.</span> : null}</div>
        <div className="flex flex-wrap gap-2">{dl}</div>
      </Card>

      {hasNeeds ? (
        <Card>
          <form onSubmit={(e) => { e.preventDefault(); onChoices(new FormData(e.currentTarget)); }}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-2)] px-5 py-3.5">
              <div>
                <h3 className="font-display text-[15px] font-bold">Pencocokan yang perlu dipilih</h3>
                <p className="text-[12.5px] text-[var(--muted)]">Associate di template yang belum cocok ke agen sistem. Yang bertanda “saran” sudah dipilih otomatis (nama paling mirip): cek, klik Ganti kalau salah. Klik kolom cari untuk melihat saran lain, atau cari sendiri (nama, kode, kantor). Pilihan disimpan dan dipakai lagi bulan berikutnya; kosong = biarkan kosong.</p>
              </div>
              <PendingButton type="submit" pending={pending} pendingText="Menyimpan…" className={btnPriCls}>Simpan &amp; isi ulang</PendingButton>
            </div>
            {r.needOffices?.length ? (
              <div className="tw"><table className="t">
                <thead><tr><th>Kantor di file LLC</th><th>Office induk di sistem</th></tr></thead>
                <tbody>{r.needOffices.map((o) => (
                  <tr key={o.officeId}><td className="whitespace-nowrap font-semibold">{o.name}</td><td>
                    <select name={`office:${o.officeId}`} defaultValue="" className={selectCls} aria-label={`Office induk untuk ${o.name}`}>
                      <option value="">— pilih —</option><option value="none">Tidak ada di sistem</option>
                      {o.options.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </td></tr>
                ))}</tbody>
              </table></div>
            ) : null}
            {r.needAssocs?.length ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[12.5px] text-[var(--muted)]">
                  <span>{allAssoc ? `Semua ${r.needAssocs.length} associate belum cocok.` : `${likely.length} associate punya saran agen atau kemungkinan punya GC.`}</span>
                  <button type="button" className={`${btnCls} !px-2.5 !py-1 !text-[12.5px]`} onClick={() => setAllAssoc((v) => !v)}>
                    {allAssoc ? `Tampilkan ${likely.length} saja` : `Tampilkan semua ${r.needAssocs.length} associate belum cocok`}
                  </button>
                </div>
                {shownAssocs.length ? (
                  <div className="tw tall"><table className="t">
                    <thead><tr><th>Kantor di file LLC</th><th>Associate (template)</th><th>Agen di sistem</th></tr></thead>
                    <tbody>{shownAssocs.map((x) => (
                      <tr key={x.assocId}>
                        <td className="whitespace-nowrap">{x.office}</td>
                        <td className="font-semibold">{x.name}</td>
                        <td><AgentPicker name={`assoc:${x.assocId}`} agents={r.agentList ?? []} label={`Cari agen sistem untuk ${x.name}`} year={r.year ?? new Date().getFullYear()}
                          suggestions={x.suggestions.flatMap((id) => byId.get(id) ?? [])} suggested={x.suggested} /></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                ) : null}
              </>
            ) : null}
          </form>
        </Card>
      ) : null}

      {r.inactiveWithGc?.length ? (
        <Card className="px-5 py-4 text-[13px]">
          <h3 className="mb-2 font-display text-[15px] font-bold">Perlu dicek</h3>
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {r.inactiveWithGc?.length ? <li>Associate INACTIVE di file tapi punya GC: {r.inactiveWithGc.join(", ")}.</li> : null}
          </ul>
        </Card>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-2)] px-5 py-3.5">
          <h3 className="font-display text-[15px] font-bold">Baris terisi</h3>
          <input type="search" placeholder="Cari kantor / nama…" className={selectCls} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari baris terisi" />
        </div>
        {rows.length ? (
          <div className="tw tall"><table className="t">
            <thead><tr><th>Kantor</th><th>Associate (LLC)</th><th>Agen (sistem)</th><th>Tipe</th><th className="num">COMMISSION</th><th className="num">LISTING</th><th className="num">LISTING AMT</th><th className="num">SALE</th><th className="num">SALE AMT</th></tr></thead>
            <tbody>{rows.map((x, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap">{x.office}</td>
                <td className="whitespace-nowrap font-semibold">{x.associate}{x.inactive ? <span className="ml-1.5"><Badge tone="amber">INACTIVE</Badge></span> : null}</td>
                <td className="whitespace-nowrap text-[var(--ink-2)]"><AgentLink id={x.agentId} name={x.agent} year={r.year ?? new Date().getFullYear()} /></td>
                <td>{x.type}</td>
                {x.cells.map((c, j) => <td key={j} className="num">{c}</td>)}
              </tr>
            ))}</tbody>
          </table></div>
        ) : <div className="px-5 py-8 text-center text-[13px] text-[var(--muted)]">Tidak ada baris.</div>}
        <div className="border-t border-[var(--line-2)] px-5 py-3 text-[12px] text-[var(--muted)]">CSV ditulis seperti format LLC (tanpa titik ribuan, pemisah sama dengan file asli); XLSX berisi kolom dan baris yang sama dengan angka. <span className="ml-1 inline-flex gap-2">{dl}</span></div>
      </Card>
    </>
  );
}
