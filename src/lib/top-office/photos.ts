import "server-only";

import { supabaseClosingAdmin } from "@/lib/supabase/client";
import { normalizePhoto } from "@/lib/top-ma/photos";

// Foto BO upload manual per office induk untuk poster Top 5 Office. Disimpan di Storage ma-photos (bucket yang sama
// dengan foto MA) di folder offices/, tanpa tabel baru: nama file = <kunci office>__<c|o>__<waktu>.png
// (c = cutout transparan, o = masih berlatar). Satu file per office; upload baru menghapus file lama.

const BUCKET = "ma-photos";
const DIR = "offices";
const NAME_RX = /^(.+)__([co])__(\d+)\.png$/;

export type OfficePhoto = { path: string; transparent: boolean; updatedAt: string };

// "GREEN_HOUSE" → "green-house", "_360" → "360". Kunci file, bukan teks tampilan.
export const officeKey = (induk: string) => induk.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "office";

const storage = () => supabaseClosingAdmin().storage.from(BUCKET);

async function listFiles(): Promise<{ name: string; key: string; transparent: boolean; at: number }[]> {
  const { data, error } = await storage().list(DIR, { limit: 1000 });
  if (error) throw new Error(`Gagal baca foto office: ${error.message}`);
  return (data ?? []).flatMap((f) => {
    const m = NAME_RX.exec(f.name);
    return m ? [{ name: f.name, key: m[1], transparent: m[2] === "c", at: Number(m[3]) }] : [];
  });
}

// Foto terbaru per kunci office.
export async function loadOfficePhotos(): Promise<Map<string, OfficePhoto>> {
  const latest = new Map<string, Awaited<ReturnType<typeof listFiles>>[number]>();
  for (const f of await listFiles()) if (!latest.has(f.key) || f.at > latest.get(f.key)!.at) latest.set(f.key, f);
  return new Map([...latest].map(([k, f]) => [k, { path: `${DIR}/${f.name}`, transparent: f.transparent, updatedAt: new Date(f.at).toISOString() }]));
}

export async function saveOfficePhoto(induk: string, file: Buffer): Promise<{ transparent: boolean }> {
  const key = officeKey(induk);
  const { png, transparent } = await normalizePhoto(file);
  const old = (await listFiles()).filter((f) => f.key === key).map((f) => `${DIR}/${f.name}`);
  const { error } = await storage().upload(`${DIR}/${key}__${transparent ? "c" : "o"}__${Date.now()}.png`, png, { contentType: "image/png", upsert: true });
  if (error) throw new Error(`Gagal simpan foto ke Storage: ${error.message}`);
  if (old.length) await storage().remove(old);
  return { transparent };
}

// Hapus foto upload → poster kembali memakai foto Franchise Owner (kalau ada).
export async function removeOfficePhoto(induk: string): Promise<number> {
  const old = (await listFiles()).filter((f) => f.key === officeKey(induk)).map((f) => `${DIR}/${f.name}`);
  if (old.length) {
    const { error } = await storage().remove(old);
    if (error) throw new Error(`Gagal hapus foto: ${error.message}`);
  }
  return old.length;
}
