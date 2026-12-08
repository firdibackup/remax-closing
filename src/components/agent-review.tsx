"use client";

import { ActionDialog, Field, inputCls } from "@/components/action-dialog";
import { CopyButton } from "@/components/copy-button";
import { changeAgentCode, fixAgentName, ignoreAgentDiff, setAgentStatus } from "@/app/actions/agent-review";
import { transferAgent } from "@/app/actions/transfer";
import type { AgentDiff, DiffField } from "@/lib/genius/agent-diff";

// Daftar "Tinjau perbedaan data agen": per agen, kolom yang berbeda antara master laporan dan Genius + aksinya.
// Aksi hanya mengubah master laporan; perbaikan di Genius lewat pesan ke admin kantor.

export type ReviewItemView = { agentId: string; code: string; name: string; diffs: AgentDiff[] };
export type OfficeOptView = { id: string; office_code: string; cabang_name: string };

const FIELD_LABEL: Record<DiffField, string> = { nama: "Nama", genius: "Nama di Genius", status: "Status", kantor: "Kantor", kode: "Agent ID" };
const priBtn = "rounded-lg bg-[var(--blue)] px-2.5 py-1 text-[12.5px] font-semibold text-white hover:bg-[var(--blue-hover)]";
const secBtn = "rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 text-[12.5px] font-semibold hover:bg-[var(--bg)]";
const check = "flex items-start gap-2 text-[13px] font-normal text-[var(--ink-2)]";

export function AgentReviewList({ items, offices }: { items: ReviewItemView[]; offices: OfficeOptView[] }) {
  return (
    <ul className="grid gap-2.5">
      {items.map((it) => (
        <li key={it.agentId} className="rounded-xl border border-[var(--amber-200)] bg-[var(--card)] p-3">
          <div className="mb-1.5 flex flex-wrap items-baseline gap-2">
            <b className="text-[14px]">{it.name}</b>
            <span className="font-mono text-[12px] text-[var(--muted)]">{it.code}</span>
          </div>
          <ul className="grid gap-2">
            {it.diffs.map((d) => <DiffRow key={d.field} it={it} d={d} offices={offices} />)}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function DiffRow({ it, d, offices }: { it: ReviewItemView; d: AgentDiff; offices: OfficeOptView[] }) {
  return (
    <li className="rounded-lg bg-[var(--amber-50)] px-3 py-2 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="rounded-md bg-[var(--card)] px-1.5 py-0.5 text-[11.5px] font-bold uppercase tracking-wide text-[var(--amber)]">{FIELD_LABEL[d.field]}</span>
        <span><span className="text-[var(--muted)]">Master:</span> <b>{d.master}</b></span>
        <span><span className="text-[var(--muted)]">Genius:</span> <b>{d.genius}</b></span>
      </div>
      <p className="mt-1 text-[12.5px] text-[var(--ink-2)]">{d.note}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <FixButton it={it} d={d} offices={offices} />
        {d.adminMessage ? <CopyButton text={d.adminMessage} label="Salin pesan untuk admin kantor" /> : null}
        <ActionDialog label="Abaikan" triggerClass={secBtn} title="Abaikan perbedaan ini?" eyebrow={`${it.code} · ${FIELD_LABEL[d.field]}`} action={ignoreAgentDiff} submit="Abaikan">
          <input type="hidden" name="code" value={it.code} />
          <input type="hidden" name="field" value={d.field} />
          <input type="hidden" name="sig" value={d.sig} />
          <p className="text-[13px] text-[var(--ink-2)]">Master tetap <b>{d.master}</b>. Perbedaan ini tidak ditampilkan lagi, kecuali data Genius berubah. Tercatat di log.</p>
        </ActionDialog>
      </div>
    </li>
  );
}

function FixButton({ it, d, offices }: { it: ReviewItemView; d: AgentDiff; offices: OfficeOptView[] }) {
  const p = d.propose;
  if (d.field === "nama") {
    return (
      <ActionDialog label="Perbaiki nama" triggerClass={priBtn} title={`Nama agen ${it.code}`} eyebrow="Perbaiki nama di master" action={fixAgentName} submit="Simpan nama">
        <input type="hidden" name="agent_id" value={it.agentId} />
        <p className="text-[13px] text-[var(--ink-2)]">Isian awal dari nama depan/tengah/belakang Genius. Ubah kalau belum tepat.</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="Nama (panggilan)"><input name="name" defaultValue={p.name ?? ""} required className={inputCls} /></Field>
          <Field label="Nama lengkap"><input name="full_name" defaultValue={p.fullName ?? ""} required className={inputCls} /></Field>
        </div>
        <label className={check}><input type="checkbox" name="sheet" defaultChecked className="mt-0.5" /> Pakai juga sebagai nama di laporan (Excel kantor)</label>
        <label className={check}><input type="checkbox" name="lines" defaultChecked className="mt-0.5" /> Ganti juga kolom MA &amp; MA Cobroke di baris periode terbuka (periode terkunci tidak diubah)</label>
      </ActionDialog>
    );
  }
  if (d.field === "status" && p.status) {
    const toActive = p.status === "aktif";
    return (
      <ActionDialog label={toActive ? "Ubah ke Aktif" : "Ubah ke Resign"} triggerClass={priBtn} title={`${it.name}: ${toActive ? "Aktif" : "Resign"}?`} eyebrow={`Status agen ${it.code}`} action={setAgentStatus} submit="Simpan status" danger={!toActive}>
        <input type="hidden" name="agent_id" value={it.agentId} />
        <input type="hidden" name="status" value={p.status} />
        <Field label="Alasan"><input name="alasan" placeholder="opsional, mis. konfirmasi admin kantor" className={inputCls} /></Field>
        <p className="text-[12.5px] text-[var(--muted)]">Transaksi yang sudah tercatat tidak berubah. {toActive ? "" : "Agen resign tidak ditawarkan lagi saat mencocokkan nama di Upload Excel."}</p>
      </ActionDialog>
    );
  }
  if (d.field === "kantor") {
    const targets = offices.filter((o) => o.office_code === p.officeCode);
    if (!targets.length) return <span className="text-[12.5px] text-[var(--red)]">Kantor {p.officeCode} belum ada di master. Tambahkan dulu di Master → Kantor.</span>;
    return (
      <ActionDialog label="Catat pindah kantor" triggerClass={priBtn} title={`Pindahkan ${it.name}`} eyebrow={`Pindah kantor · ${it.code}`} action={transferAgent} submit="Pindahkan">
        <input type="hidden" name="agent_id" value={it.agentId} />
        <Field label="Kantor tujuan"><select name="office_id" required className={inputCls}>{targets.map((o) => <option key={o.id} value={o.id}>{o.cabang_name}</option>)}</select></Field>
        <Field label="Tanggal efektif" hint={p.effective ? "Diisi dari tanggal akun Genius dibuat saat pindah. Ubah kalau kantor memberi tanggal lain." : "Tanyakan ke kantor kalau belum pasti."}>
          <input type="date" name="effective" required defaultValue={p.effective ?? ""} className={inputCls} />
        </Field>
        <label className={check}><input type="checkbox" name="move_open" className="mt-0.5" /> Pindahkan juga transaksi sejak tanggal efektif di periode terbuka (dihitung ulang dengan tarif kantor baru)</label>
        <p className="text-[12.5px] text-[var(--muted)]">Transaksi sebelum tanggal efektif tetap di kantor lama. Tercatat di log.</p>
      </ActionDialog>
    );
  }
  if (d.field === "kode" && p.code) {
    return (
      <ActionDialog label={`Ganti ke ${p.code}`} triggerClass={priBtn} title={`Ganti Agent ID ${it.code} → ${p.code}?`} eyebrow={it.name} action={changeAgentCode} submit="Ganti Agent ID">
        <input type="hidden" name="agent_id" value={it.agentId} />
        <input type="hidden" name="code" value={p.code} />
        <p className="text-[13px] text-[var(--ink-2)]">Riwayat transaksi tetap di agen ini. Setelah diganti, cek lagi: kalau kantornya juga berubah, catat pindah kantor dengan tanggal efektif{p.effective ? ` (akun baru dibuat ${p.effective})` : ""}.</p>
      </ActionDialog>
    );
  }
  return null;
}

// Agen dari closing yang belum ada di master tetapi kode lamanya ada (kode sementara / akun sebelum pindah kantor).
export function ChangeCodeButton({ agentId, from, to, name }: { agentId: string; from: string; to: string; name: string }) {
  return (
    <ActionDialog label={`Ganti ${from} → ${to}`} triggerClass={priBtn} title={`Ganti Agent ID ${from} → ${to}?`} eyebrow={name} action={changeAgentCode} submit="Ganti Agent ID">
      <input type="hidden" name="agent_id" value={agentId} />
      <input type="hidden" name="code" value={to} />
      <p className="text-[13px] text-[var(--ink-2)]">Di Genius, <b>{to}</b> adalah akun baru milik orang yang sama dengan <b>{from}</b> ({name}). Riwayat transaksi tetap. Setelah itu tarik ulang closing.</p>
    </ActionDialog>
  );
}
