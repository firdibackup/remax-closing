"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OfficeEntry } from "@/lib/top-office/data";
import { deleteOfficePhoto, uploadOfficePhoto } from "@/app/actions/top-office";
import { ActionDialog, Field, inputCls } from "@/components/action-dialog";
import { DownloadButton } from "@/components/pending";
import { CHECKER, Preview } from "@/components/top-ma-poster";
import { Badge, Card, btnCls, btnPriCls, rupiah } from "@/components/ui";

// Editor poster Top 5 Office: 5 slot (foto BO + nama kantor) di kiri, pratinjau dan unduh di kanan.
// Nama kantor hanya ikut di URL gambar (tidak disimpan); foto upload disimpan per office dan dipakai lagi bulan berikutnya.

const CANVAS = { w: 7219, h: 3748 }; // sama dengan render.ts (server-only)
const MAX_TEXT = 60;
const DEBOUNCE_MS = 600;
const PREVIEW_W = 1400;
const smBtn = `${btnCls} !px-2.5 !py-1 !text-[12.5px]`;

const initialTexts = (entries: OfficeEntry[]) => Object.fromEntries(entries.map((e) => [e.rank, e.office])) as Record<number, string>;

function photoVersion(entries: OfficeEntry[]) {
  let h = 0;
  for (const c of entries.map((e) => `${e.induk}:${e.photo.updatedAt ?? ""}:${e.photo.path ?? ""}`).join("|")) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

export function OfficePosterEditor({ entries, filters, label }: { entries: OfficeEntry[]; filters: Record<string, string>; label: string }) {
  const [texts, setTexts] = useState(() => initialTexts(entries));
  const params = useMemo(() => entries.flatMap((e): [string, string][] => {
    const v = texts[e.rank]?.trim() ?? "";
    return v && v !== e.office ? [[`office${e.rank}`, v]] : [];
  }), [entries, texts]);
  const key = JSON.stringify(params);
  const [debounced, setDebounced] = useState(key);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(key), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [key]);
  const [retry, setRetry] = useState(0);
  const version = photoVersion(entries);
  const base = Object.entries(filters);
  const previewSrc = `/top-office/poster/image?${new URLSearchParams([...base, ...(JSON.parse(debounced) as [string, string][]), ["w", String(PREVIEW_W)], ["v", version], ...(retry ? [["r", String(retry)] as [string, string]] : [])])}`;
  const downloadHref = (format: "png" | "jpg") => `/top-office/poster/image?${new URLSearchParams([...base, ...params, ["format", format], ["download", "1"], ["v", version]])}`;
  const ready = entries.filter((e) => e.photo.path && e.photo.transparent).length;
  const none = entries.filter((e) => !e.photo.path).length;

  return (
    <div className="flex flex-col gap-4">
      {/* Poster melebar (7219×3748): pratinjau di atas, isi slot di bawah. */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-[15px] font-bold">Pratinjau Top 5 Office · {label}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <a href={previewSrc} target="_blank" rel="noreferrer" className="text-[12px] font-medium text-[var(--muted)] hover:text-[var(--ink)]">{CANVAS.w} × {CANVAS.h} px ↗</a>
            <DownloadButton href={downloadHref("png")} className={btnPriCls}>Download PNG</DownloadButton>
            <DownloadButton href={downloadHref("jpg")} className={btnCls}>Download JPG</DownloadButton>
          </div>
        </div>
        <Preview key={previewSrc} src={previewSrc} alt={`Pratinjau poster Top 5 Office ${label}`} ratio={`${CANVAS.w} / ${CANVAS.h}`}
          pendingEdit={key !== debounced} onRetry={() => setRetry((r) => r + 1)} />
        <p className="mt-2 text-[12px] text-[var(--muted)]">Ukuran penuh, butuh sekitar 10–20 detik. PNG untuk kualitas terbaik; JPG lebih kecil untuk WhatsApp.</p>
      </Card>

      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-2)] px-4 py-3.5">
          <div>
            <h3 className="font-display text-[16px] font-bold">Isi poster · peringkat 1–{entries.length}</h3>
            <div className="mt-1 flex flex-wrap gap-1.5 text-[12.5px]">
              {none ? <Badge tone="red">{none} tanpa foto</Badge> : null}
              <Badge tone="green">{ready}/{entries.length} foto cutout siap</Badge>
            </div>
          </div>
          {params.length ? <button type="button" className={smBtn} onClick={() => setTexts(initialTexts(entries))}>Kembalikan nama awal</button> : null}
        </div>
        <ol className="grid divide-y divide-[var(--line-2)] xl:grid-cols-5 xl:divide-x xl:divide-y-0">
          {entries.map((e) => (
            <OfficeSlot key={e.rank} e={e} value={texts[e.rank] ?? ""} onChange={(v) => setTexts((t) => ({ ...t, [e.rank]: v }))} />
          ))}
        </ol>
        <div className="border-t border-[var(--line-2)] bg-[var(--head)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--muted)]">
          <b className="text-[var(--ink-2)]">Catatan.</b> Foto awal diambil dari Franchise Owner office itu di master (foto Genius-nya).
          Upload foto BO per office untuk mengganti; foto upload dipakai lagi bulan berikutnya. Nama kantor ditulis tanpa “REMAX” karena logo sudah ada di plat.
        </div>
      </Card>
    </div>
  );
}

function OfficeSlot({ e, value, onChange }: { e: OfficeEntry; value: string; onChange: (v: string) => void }) {
  const p = e.photo;
  return (
    <li className="flex min-w-0 gap-3 px-4 py-4 xl:flex-col">
      <div className="h-[120px] w-[90px] flex-none overflow-hidden rounded-lg border border-[var(--line)] xl:mx-auto" style={CHECKER}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.thumb ? <img src={p.thumb} alt={`Foto BO ${e.induk}`} loading="lazy" className="h-full w-full object-cover object-top" />
          : <div className="grid h-full place-items-center px-1 text-center text-[10.5px] text-[var(--muted)]">Tanpa foto</div>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <Badge tone={e.rank === 1 ? "red" : e.rank <= 3 ? "blue" : "gray"}>#{e.rank}</Badge>
          <b className="truncate text-[14px]" title={e.induk}>{e.induk}</b>
        </div>
        <div className="text-[12px] text-[var(--muted)]">GC {rupiah(e.gc)} · {e.count} transaksi</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {p.state === "manual" ? <Badge tone="gray">Upload</Badge> : p.state === "bo" ? <Badge tone="gray" >BO: {e.bo?.name}</Badge> : null}
          {p.path ? (p.transparent ? <Badge tone="green">Cutout ✓</Badge> : <Badge tone="amber">Perlu cutout</Badge>) : <Badge tone="red">Tidak ada foto</Badge>}
        </div>
        {p.note ? <span className="text-[11.5px] leading-snug text-[var(--muted)]">{p.note}</span> : null}
        {e.boCount > 1 && p.state !== "manual" ? <span className="text-[11.5px] leading-snug text-[var(--muted)]">{e.boCount} Franchise Owner; foto default dari {e.bo?.name}.</span> : null}
        <Field label="Nama di poster">
          <input className={`${inputCls} w-full`} value={value} maxLength={MAX_TEXT} placeholder={e.office} onChange={(ev) => onChange(ev.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          <UploadOfficePhoto induk={e.induk} />
          {p.state === "manual" ? (
            <ActionDialog label="Hapus upload" triggerClass={smBtn} eyebrow={e.induk} title="Hapus foto upload" action={deleteOfficePhoto} submit="Hapus" danger>
              <input type="hidden" name="induk" value={e.induk} />
              <p className="text-[13.5px] text-[var(--ink-2)]">Foto upload {e.induk} dihapus. Poster kembali memakai foto Franchise Owner{e.bo ? ` (${e.bo.name})` : ""}, kalau ada.</p>
            </ActionDialog>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function UploadOfficePhoto({ induk }: { induk: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const reset = () => {
    setPreview(null);
    setErr("");
    if (inputRef.current) inputRef.current.value = "";
  };
  return (
    <ActionDialog label="Upload foto BO" triggerClass={smBtn} eyebrow={induk} title="Upload foto BO untuk poster" action={uploadOfficePhoto} submit="Simpan foto"
      pendingText="Mengunggah…" onSuccess={reset}>
      <input type="hidden" name="induk" value={induk} />
      <div className="flex gap-4">
        <div className="h-[132px] w-[100px] flex-none overflow-hidden rounded-lg border border-[var(--line)]" style={CHECKER}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="Foto yang dipilih" className="h-full w-full object-cover object-top" />
            : <div className="grid h-full place-items-center px-2 text-center text-[11px] text-[var(--muted)]">Belum dipilih</div>}
        </div>
        <div className="min-w-0 flex-1">
          <Field label="File foto" hint="PNG cutout transparan, setengah badan. JPG boleh, maks 5 MB.">
            <input ref={inputRef} type="file" name="photo" accept=".png,.jpg,.jpeg,image/png,image/jpeg" required
              className={`${inputCls} file:mr-3 file:rounded-md file:border-0 file:bg-[var(--blue-50)] file:px-2.5 file:py-1 file:text-[12.5px] file:font-semibold file:text-[var(--blue-ink)]`}
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                setErr(f && f.size > 5 * 1024 * 1024 ? "File lebih dari 5 MB." : f && !/\.(png|jpe?g)$/i.test(f.name) ? "File harus PNG atau JPG." : "");
                setPreview(f ? URL.createObjectURL(f) : null);
              }} />
          </Field>
          {err ? <div role="alert" className="mt-1.5 text-[12.5px] font-medium text-[var(--red)]">{err}</div> : null}
        </div>
      </div>
    </ActionDialog>
  );
}
