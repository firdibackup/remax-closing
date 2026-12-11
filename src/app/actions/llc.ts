"use server";

import { revalidatePath } from "next/cache";
import { audit, fail, ok, str, type ActionResult } from "@/lib/closing/audit";
import { deleteLlcUpload, fillLlc, isSavedKey, loadLlcUpload, saveLlcUpload, saveMapping, type LlcMapping, type LlcResult } from "@/lib/llc/service";

// Laporan REMAX LLC: baca CSV YTDStatUpload (teks dari browser, atau file tersimpan lewat saved_key), simpan pilihan
// pencocokan bila ada, lalu isi kolom statistik. File baru yang berhasil dibaca disimpan di "Upload tersimpan" per periode.
// Field pilihan: office:<OFFICEID> = induk | "none", assoc:<ASSOCIATEID> = agent_id | "none" (kosong = biarkan).
const MAX_CHARS = 3_000_000;
const ID_RX = /^[0-9A-Za-z-]{1,64}$/;

export async function runLlc(_: LlcResult, fd: FormData): Promise<LlcResult> {
  const savedKey = str(fd, "saved_key");
  let text = String(fd.get("csv") ?? "");
  let name = String(fd.get("file_name") ?? "YTDStatUpload.csv").slice(0, 200);
  const fromSaved = !text.trim() && isSavedKey(savedKey);
  if (fromSaved) {
    const saved = await loadLlcUpload(savedKey);
    if (!saved) return { ok: false, message: "File tersimpan tidak ditemukan (mungkin sudah dihapus). Upload ulang file-nya." };
    text = saved.text;
    name = saved.fileName;
  }
  if (!text.trim()) return { ok: false, message: "Pilih file CSV YTDStatUpload dari REMAX LLC." };
  if (text.length > MAX_CHARS) return { ok: false, message: "File terlalu besar untuk laporan YTDStatUpload." };

  const patch: LlcMapping = { offices: {}, agents: {}, assocs: {} };
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string" || !v) continue;
    const [kind, id] = k.split(":");
    if (!id || !ID_RX.test(id) || v.length > 100) continue;
    if (kind === "office") patch.offices[id] = v;
    if (kind === "assoc" && (v === "none" || ID_RX.test(v))) patch.assocs[id] = v;
  }
  const changed = Object.keys(patch.offices).length + Object.keys(patch.assocs).length;
  if (changed) {
    await saveMapping(patch);
    await audit("llc_pencocokan", "llc_mapping", null, { kantor: Object.keys(patch.offices).length, associate: Object.keys(patch.assocs).length });
  }
  const res = await fillLlc(text, name);
  if (!res?.ok || !res.year || !res.month) return res;
  const key = `${res.year}-${String(res.month).padStart(2, "0")}`;
  let note = "";
  if (!fromSaved) {
    // Simpan otomatis supaya bisa dibuka lagi; gagal simpan tidak menggagalkan hasil isi.
    try {
      await saveLlcUpload(text, name, { year: res.year, month: res.month, filled: res.filled?.length ?? 0, rows: res.rows ?? 0 });
      await audit("llc_upload", "llc_upload", key, { file: name, baris_terisi: res.filled?.length ?? 0 });
      revalidatePath("/llc");
      note = " File disimpan di Upload tersimpan.";
    } catch (e) {
      note = ` File belum tersimpan (${e instanceof Error ? e.message : "gagal"}).`;
    }
  }
  return { ...res, savedKey: key, message: `${changed ? `${changed} pencocokan disimpan. ` : ""}${res.message}${note}` };
}

export async function deleteLlcSaved(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const key = str(fd, "key");
  if (!isSavedKey(key)) return fail("Periode tidak valid.");
  if (!(await deleteLlcUpload(key))) return fail("File tersimpan tidak ditemukan.");
  await audit("llc_upload_hapus", "llc_upload", key, {});
  revalidatePath("/llc");
  return ok("File tersimpan dihapus.");
}
