"use server";

import { revalidatePath } from "next/cache";
import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { audit, fail, ok, str, type ActionResult } from "@/lib/closing/audit";
import { MAX_UPLOAD_BYTES } from "@/lib/top-ma/photos";
import { removeOfficePhoto, saveOfficePhoto } from "@/lib/top-office/photos";

// Foto BO per office induk untuk poster Top 5 Office: upload manual, atau hapus supaya kembali ke foto Franchise Owner.
const IMAGE_TYPES = ["image/png", "image/jpeg"];

async function knownInduk(induk: string): Promise<boolean> {
  if (!induk || induk.length > 100) return false;
  const { count, error } = await supabaseClosingAdmin().from("offices").select("id", { count: "exact", head: true }).eq("induk_name", induk);
  if (error) throw new Error(`Gagal baca kantor: ${error.message}`);
  return !!count;
}

export async function uploadOfficePhoto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const induk = str(fd, "induk");
  const file = fd.get("photo");
  if (!(await knownInduk(induk))) return fail("Office tidak ditemukan di master.");
  if (!(file instanceof File) || !file.size) return fail("Pilih file foto dulu.");
  if (!IMAGE_TYPES.includes(file.type)) return fail("Foto harus PNG atau JPG (PNG cutout transparan paling bagus).");
  if (file.size > MAX_UPLOAD_BYTES) return fail("Foto maksimal 5 MB.");
  let transparent: boolean;
  try {
    ({ transparent } = await saveOfficePhoto(induk, Buffer.from(await file.arrayBuffer())));
  } catch (e) {
    return fail(e instanceof Error && /Storage/.test(e.message) ? e.message : "File bukan gambar yang bisa dibaca.");
  }
  await audit("foto_office_upload", "office_photos", induk, { file: file.name, transparent });
  revalidatePath("/top-office");
  return ok(transparent ? `Foto ${induk} disimpan.` : `Foto ${induk} disimpan, tapi latarnya belum transparan. Upload PNG cutout supaya rapi di poster.`);
}

export async function deleteOfficePhoto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const induk = str(fd, "induk");
  if (!(await knownInduk(induk))) return fail("Office tidak ditemukan di master.");
  const n = await removeOfficePhoto(induk);
  if (!n) return fail("Office ini belum punya foto upload.");
  await audit("foto_office_hapus", "office_photos", induk, {});
  revalidatePath("/top-office");
  return ok(`Foto upload ${induk} dihapus. Poster memakai foto Franchise Owner kalau ada.`);
}
