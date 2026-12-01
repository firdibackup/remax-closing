"use server";

import { audit } from "@/lib/closing/audit";
import { fillLlc, saveMapping, type LlcMapping, type LlcResult } from "@/lib/llc/service";

// Laporan REMAX LLC: baca CSV YTDStatUpload (teks dari browser), simpan pilihan pencocokan bila ada, lalu isi kolom statistik.
// Field pilihan: office:<OFFICEID> = induk | "none", agent:<agent_id> = ASSOCIATEID | "none" (kosong = biarkan).
const MAX_CHARS = 3_000_000;
const ID_RX = /^[0-9A-Za-z-]{1,64}$/;

export async function runLlc(_: LlcResult, fd: FormData): Promise<LlcResult> {
  const text = String(fd.get("csv") ?? "");
  const name = String(fd.get("file_name") ?? "YTDStatUpload.csv").slice(0, 200);
  if (!text.trim()) return { ok: false, message: "Pilih file CSV YTDStatUpload dari REMAX LLC." };
  if (text.length > MAX_CHARS) return { ok: false, message: "File terlalu besar untuk laporan YTDStatUpload." };

  const patch: LlcMapping = { offices: {}, agents: {} };
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string" || !v) continue;
    const [kind, id] = k.split(":");
    if (!id || !ID_RX.test(id) || v.length > 100) continue;
    if (kind === "office") patch.offices[id] = v;
    if (kind === "agent" && (v === "none" || ID_RX.test(v))) patch.agents[id] = v;
  }
  const changed = Object.keys(patch.offices).length + Object.keys(patch.agents).length;
  if (changed) {
    await saveMapping(patch);
    await audit("llc_pencocokan", "llc_mapping", null, { kantor: Object.keys(patch.offices).length, agen: Object.keys(patch.agents).length });
  }
  const res = await fillLlc(text, name);
  return res && changed ? { ...res, message: `${changed} pencocokan disimpan. ${res.message}` } : res;
}
