"use server";

import { refreshAll } from "@/lib/closing/cache";
import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { audit, fail, ok, str, type ActionResult } from "@/lib/closing/audit";
import { isWritable, type PeriodLike } from "@/lib/closing/periods";
import { ignoreDiff } from "@/lib/genius/agent-review";

// Aksi "Tinjau perbedaan data agen" (Input Closing ID & Master → Cek ke Genius). Hanya mengubah master laporan;
// data Genius tidak pernah diubah. Pindah kantor memakai transferAgent (actions/transfer.ts).

const UUID = /^[0-9a-f-]{36}$/i;
const CODE = /^[A-Z0-9]{3,12}$/;
const FIELDS = ["nama", "genius", "status", "kantor", "kode"];
const done = (msg: string) => { refreshAll(); return ok(msg); };

type LineRow = { id: string; closing_code: string; periods: PeriodLike | null };

// Nama baru juga dipakai di baris periode terbuka (kolom MA agen ini & kolom MA Cobroke pasangannya). Periode terkunci tidak diubah.
async function renameOpenLines(agentId: string, oldNames: string[], newName: string): Promise<{ ma: number; cobroke: number; locked: number } | string> {
  const db = supabaseClosingAdmin();
  const { data, error } = await db.from("commission_lines").select("id,closing_code,periods!period_id(year,month,status,cutoff_at)").eq("agent_id", agentId).is("batal_at", null).limit(5000);
  if (error) return `Gagal baca transaksi agen: ${error.message}`;
  const rows = (data ?? []) as unknown as LineRow[];
  const open = rows.filter((l) => l.periods && isWritable(l.periods));
  if (!open.length) return { ma: 0, cobroke: 0, locked: rows.length };
  const ma = await db.from("commission_lines").update({ ma_name: newName }).in("id", open.map((l) => l.id)).select("id");
  if (ma.error) return `Gagal ubah kolom MA: ${ma.error.message}`;
  const names = [...new Set(oldNames.filter((n) => n && n !== newName))];
  const cob = names.length
    ? await db.from("commission_lines").update({ ma_cobroke: newName }).in("closing_code", [...new Set(open.map((l) => l.closing_code))]).neq("agent_id", agentId).in("ma_cobroke", names).is("batal_at", null).select("id")
    : { data: [], error: null };
  if (cob.error) return `Gagal ubah kolom MA Cobroke: ${cob.error.message}`;
  return { ma: ma.data?.length ?? 0, cobroke: cob.data?.length ?? 0, locked: rows.length - open.length };
}

export async function fixAgentName(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = str(fd, "agent_id"), name = str(fd, "name").toUpperCase(), full_name = str(fd, "full_name").toUpperCase();
  if (!UUID.test(id)) return fail("Agen tidak valid.");
  if (!name || !full_name) return fail("Nama dan nama lengkap wajib diisi.");
  const db = supabaseClosingAdmin();
  const { data: before, error: bErr } = await db.from("agents").select("employee_code,name,full_name,sheet_name").eq("id", id).single();
  if (bErr) return fail(`Gagal baca agen: ${bErr.message}`);
  const sheet = fd.get("sheet") === "on" ? { sheet_name: full_name } : {};
  const { error } = await db.from("agents").update({ name, full_name, ...sheet, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return fail(`Gagal menyimpan: ${error.message}`);
  const lines = fd.get("lines") === "on" ? await renameOpenLines(id, [before.name, before.full_name, before.sheet_name].filter(Boolean) as string[], full_name) : null;
  await audit("ubah_nama_agen_genius", "agents", id, { employee_code: before.employee_code, sebelum: { name: before.name, full_name: before.full_name }, sesudah: { name, full_name, ...sheet }, ...(lines && typeof lines !== "string" ? { baris: lines } : {}) });
  refreshAll();
  if (typeof lines === "string") return fail(`Nama master sudah diganti, tetapi ${lines}`);
  const extra = lines ? ` ${lines.ma} baris MA dan ${lines.cobroke} baris MA Cobroke di periode terbuka ikut diganti.${lines.locked ? ` ${lines.locked} baris di periode terkunci tidak diubah.` : ""}` : "";
  return ok(`Nama ${before.employee_code} sekarang ${full_name} (${name}).${extra}`);
}

export async function setAgentStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = str(fd, "agent_id"), status = str(fd, "status");
  if (!UUID.test(id) || !["aktif", "resign"].includes(status)) return fail("Permintaan tidak valid.");
  const db = supabaseClosingAdmin();
  const { data, error } = await db.from("agents").update({ status, updated_at: new Date().toISOString() }).eq("id", id).select("employee_code").single();
  if (error) return fail(`Gagal menyimpan: ${error.message}`);
  await audit("ubah_status_agen_genius", "agents", id, { employee_code: data.employee_code, status, alasan: str(fd, "alasan") || "sesuai Genius" });
  return done(`Status ${data.employee_code} sekarang ${status === "aktif" ? "Aktif" : "Resign"}. Transaksi lama tidak berubah.`);
}

// Ganti Agent ID master ke kode Genius baru (kode sementara → tetap, atau akun baru setelah pindah kantor). Riwayat ikut.
export async function changeAgentCode(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = str(fd, "agent_id"), code = str(fd, "code").toUpperCase();
  if (!UUID.test(id) || !CODE.test(code)) return fail("Agen atau Agent ID tidak valid.");
  const db = supabaseClosingAdmin();
  const { data: taken, error: tErr } = await db.from("agents").select("id,name").eq("employee_code", code).maybeSingle();
  if (tErr) return fail(tErr.message);
  if (taken && taken.id !== id) return fail(`Agent ID ${code} sudah dipakai agen lain di master (${taken.name}). Gabungkan manual: pilih salah satu, lalu tandai yang lain Resign.`);
  const { data: before, error: bErr } = await db.from("agents").select("employee_code").eq("id", id).single();
  if (bErr) return fail(bErr.message);
  const { error } = await db.from("agents").update({ employee_code: code, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return fail(`Gagal menyimpan: ${error.message}`);
  await audit("ganti_kode_agen_genius", "agents", id, { sebelum: before.employee_code, sesudah: code });
  return done(`Agent ID ${before.employee_code} diganti menjadi ${code}. Riwayat transaksi tetap. Tarik ulang closing untuk melanjutkan.`);
}

export async function ignoreAgentDiff(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const code = str(fd, "code").toUpperCase(), field = str(fd, "field"), sig = str(fd, "sig");
  if (!CODE.test(code) || !FIELDS.includes(field) || !sig) return fail("Permintaan tidak valid.");
  try {
    await ignoreDiff(code, field, sig);
  } catch (e) {
    return fail((e as Error).message);
  }
  await audit("abaikan_beda_genius", "agents", code, { kolom: field, nilai_genius: sig });
  return done("Perbedaan diabaikan. Muncul lagi kalau data Genius berubah.");
}
