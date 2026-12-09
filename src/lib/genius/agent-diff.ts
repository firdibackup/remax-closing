// Perbedaan data agen antara master laporan dan Genius, per kolom (nama, status, kantor, kode).
// Murni (tanpa DB/API) supaya bisa dites. Sumber kasus: A26290 — kolom nama Genius berisi nama agen lain
// (Debby) padahal nama depan/tengah/belakang, panggilan, dan email milik Rico.

// Akun agen Genius, hanya kolom yang dibandingkan (tanpa data pribadi).
export type GeniusPerson = {
  code: string;
  tempCode: string | null;
  userId: string | null;
  status: string; // ACTIVE | OPEN | TRANSFERED
  name: string; // user.name: kolom yang dikirim Genius sebagai agent.name di closing
  fullName: string; // nama depan + tengah + belakang (fallback user.name)
  nickName: string;
  officeCode: string | null;
  officeName: string | null;
  createdAt: string | null; // ISO
  transferRemark: boolean; // akun dibuat otomatis dari pindah kantor
};

export type MasterAgent = {
  id: string;
  code: string;
  name: string;
  fullName: string | null;
  sheetName: string | null;
  aliases: string[];
  status: string; // aktif | resign
  officeCode: string | null; // kantor saat ini
  officeName: string | null;
  officeInduk?: string | null; // office induk kantor saat ini (aturan satelit)
};

export type DiffField = "nama" | "genius" | "status" | "kantor" | "kode";

export type AgentDiff = {
  field: DiffField;
  master: string;
  genius: string;
  note: string;
  // Usulan perbaikan master (diisi awal di dialog, tetap bisa diedit admin).
  propose: { name?: string; fullName?: string; status?: "aktif" | "resign"; officeCode?: string; effective?: string | null; code?: string };
  // Tanda tangan nilai Genius; "Abaikan" menyimpan ini, perbedaan muncul lagi kalau Genius berubah.
  sig: string;
  adminMessage: string | null; // teks siap kirim ke admin kantor (perbaikan di Genius)
};

const ACTIVE = new Set(["ACTIVE", "OPEN"]);
const MIN_TOKEN = 2;
const TWIN_MIN_SHARED = 2;
const TWIN_MIN_TOKEN = 3;

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
export const upper = (s: string | null | undefined) => clean(s).toUpperCase();

export function tokens(...names: (string | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const n of names) for (const t of upper(n).split(/[^A-Z]+/)) if (t.length >= MIN_TOKEN) out.add(t);
  return out;
}

const shares = (a: Set<string>, b: Set<string>) => [...a].some((t) => b.has(t));
const sharedLong = (a: Set<string>, b: Set<string>) => [...a].filter((t) => t.length >= TWIN_MIN_TOKEN && b.has(t)).length;

// Bentuk dari objek /employees Genius.
export function toPerson(e: {
  employeeCode: string | null; tempEmployeeCode?: string | null; userId?: string | null; status: string; createdAt?: string | null;
  user: { name?: string | null; firstName?: string | null; middleName?: string | null; lastName?: string | null; nickName?: string | null } | null;
  office?: { officeCode: string | null; officeName: string | null } | null;
  employeeRole?: { actionRemark?: string | null }[] | null;
}): GeniusPerson | null {
  if (!e.employeeCode) return null;
  const u = e.user ?? {};
  const parts = clean([u.firstName, u.middleName, u.lastName].filter(Boolean).join(" "));
  return {
    code: e.employeeCode.toUpperCase(),
    tempCode: e.tempEmployeeCode ? e.tempEmployeeCode.toUpperCase() : null,
    userId: e.userId ?? null,
    status: (e.status ?? "").toUpperCase(),
    name: clean(u.name),
    fullName: parts || clean(u.name),
    nickName: clean(u.nickName),
    officeCode: e.office?.officeCode ?? null,
    officeName: e.office?.officeName ?? null,
    createdAt: e.createdAt ?? null,
    transferRemark: (e.employeeRole ?? []).some((r) => /transfer/i.test(r.actionRemark ?? "")),
  };
}

// Kolom nama Genius tidak nyambung dengan nama depan/tengah/belakang & panggilan (kasus A26290).
export const nameInconsistent = (p: GeniusPerson) =>
  !!p.name && !!(p.fullName || p.nickName) && p.fullName !== p.name && !shares(tokens(p.name), tokens(p.fullName, p.nickName));

// Nama yang diusulkan untuk master: panggilan (name) + nama lengkap dari nama depan/tengah/belakang.
export const proposedNames = (p: GeniusPerson) => ({ name: upper(p.nickName || p.fullName), fullName: upper(p.fullName) });

// Agen master lain (kode beda) yang namanya mirip kolom nama Genius → kemungkinan nama orang lain tertukar.
export function nameTwin(p: GeniusPerson, self: string | null, others: MasterAgent[]): MasterAgent | null {
  const t = tokens(p.name);
  let best: MasterAgent | null = null, bestN = 0;
  for (const o of others) {
    if (o.code === self || o.code === p.code) continue;
    const n = sharedLong(t, tokens(o.fullName, o.name, o.sheetName));
    if (n >= TWIN_MIN_SHARED && n > bestN) { best = o; bestN = n; }
  }
  return best;
}

const label = (a: MasterAgent) => `${a.code} ${a.fullName || a.name}`;
const isoDate = (s: string | null) => (s ? new Date(new Date(s).getTime() + 7 * 3_600_000).toISOString().slice(0, 10) : null); // tanggal WIB

const fixNameMessage = (p: GeniusPerson) =>
  `Mohon dibetulkan di Genius: kolom nama akun ${p.code} masih "${p.name}". Seharusnya "${p.fullName}" (panggilan ${p.nickName || "-"}).`;

// Semua perbedaan satu agen master terhadap Genius. person = akun Genius dengan kode yang sama (null = tidak ada);
// sameUser = akun Genius lain milik orang yang sama (userId sama), untuk kasus pindah kantor dengan kode baru.
// indukOfCode: Office ID Genius → nama induk kantor master; pindah antar-satelit satu induk bukan beda kantor.
export function diffAgent(m: MasterAgent, person: GeniusPerson | null, ctx: { others: MasterAgent[]; sameUser?: GeniusPerson[]; indukOfCode?: Map<string, Set<string>> }): AgentDiff[] {
  const out: AgentDiff[] = [];
  const masterName = m.fullName || m.name;
  if (!person) {
    if (m.status === "aktif") out.push({ field: "status", master: "Aktif", genius: "Tidak ada di Genius", note: `Agent ID ${m.code} tidak ditemukan di Genius. Kalau agen sudah keluar, ubah status ke Resign.`, propose: { status: "resign" }, sig: "missing", adminMessage: null });
    return out;
  }

  // Kode: akun ini sudah dipindah (TRANSFERED) dan orang yang sama punya akun aktif dengan kode lain.
  if (person.status === "TRANSFERED") {
    const next = (ctx.sameUser ?? []).find((x) => x.code !== person.code && ACTIVE.has(x.status));
    if (next && m.status === "aktif") {
      out.push({
        field: "kode", master: m.code, genius: `${next.code} · ${next.officeName ?? next.officeCode ?? "-"}`,
        note: `Akun ${m.code} sudah dipindah di Genius. Agen ini sekarang memakai Agent ID ${next.code} di ${next.officeName ?? next.officeCode}. Ganti kode master supaya closing berikutnya cocok; pindah kantornya dicatat terpisah.`,
        propose: { code: next.code, officeCode: next.officeCode ?? undefined, effective: isoDate(next.createdAt) }, sig: next.code, adminMessage: null,
      });
      return out;
    }
    if (m.status === "aktif") out.push({ field: "status", master: "Aktif", genius: "TRANSFERED (akun lama)", note: `Akun ${m.code} sudah dipindah di Genius dan akun barunya tidak ditemukan. Cek ke kantor; kalau agen sudah keluar, ubah status ke Resign.`, propose: { status: "resign" }, sig: "TRANSFERED", adminMessage: null });
    return out;
  }

  // Nama: master dan Genius tidak punya satu kata pun yang sama → kemungkinan orang berbeda / salah isi.
  const proposed = proposedNames(person);
  const inconsistent = nameInconsistent(person);
  const twin = nameTwin(person, m.code, ctx.others);
  const twinNote = twin && inconsistent ? ` Nama "${person.name}" mirip agen lain di master: ${label(twin)}.` : "";
  const masterT = tokens(m.fullName, m.name, m.sheetName, ...m.aliases);
  // Dibandingkan dengan nama depan/belakang & panggilan, bukan kolom nama (yang bisa salah isi seperti A26290).
  if (!shares(masterT, tokens(person.fullName, person.nickName))) {
    out.push({
      field: "nama", master: masterName, genius: `${person.fullName}${person.nickName ? ` (${person.nickName})` : ""}`,
      note: `Nama master tidak cocok dengan Genius.${inconsistent ? ` Kolom nama Genius juga tidak konsisten: "${person.name}".` : ""}${twinNote}`,
      propose: proposed, sig: `${person.name}|${person.fullName}|${person.nickName}`, adminMessage: inconsistent ? fixNameMessage(person) : null,
    });
  } else if (inconsistent) {
    // Master sudah benar, tetapi Genius masih salah isi: hanya perlu diteruskan ke admin kantor.
    out.push({
      field: "genius", master: masterName, genius: person.name,
      note: `Master sudah benar. Kolom nama di Genius masih "${person.name}", tidak cocok dengan nama depan/belakang "${person.fullName}" dan panggilan "${person.nickName}".${twinNote} Closing dari Genius tetap memakai nama master.`,
      propose: {}, sig: `${person.name}|${person.fullName}|${person.nickName}`, adminMessage: fixNameMessage(person),
    });
  }

  // Status.
  const gActive = ACTIVE.has(person.status);
  if (gActive && m.status !== "aktif") {
    out.push({ field: "status", master: "Resign", genius: person.status, note: "Di Genius agen ini masih aktif.", propose: { status: "aktif" }, sig: person.status, adminMessage: null });
  }

  // Kantor saat ini (hanya untuk akun aktif).
  const sameInduk = !!m.officeInduk && !!ctx.indukOfCode?.get(person.officeCode ?? "")?.has(m.officeInduk);
  if (gActive && person.officeCode && m.officeCode !== person.officeCode && !sameInduk) {
    out.push({
      field: "kantor", master: m.officeName ?? m.officeCode ?? "(belum ada)", genius: `${person.officeName ?? person.officeCode} (${person.officeCode})`,
      note: person.transferRemark
        ? `Di Genius agen dipindah ke ${person.officeName}; akun ini dibuat ${isoDate(person.createdAt)} dari pindah kantor. Catat pindah kantor dengan tanggal efektif supaya closing lama tetap di kantor lama.`
        : `Kantor master berbeda dengan Genius. Catat pindah kantor dengan tanggal efektif yang benar (tanyakan ke kantor kalau belum pasti).`,
      propose: { officeCode: person.officeCode, effective: person.transferRemark ? isoDate(person.createdAt) : null }, sig: person.officeCode, adminMessage: null,
    });
  }
  return out;
}

// Agen dari closing yang belum ada di master: kode master lama milik orang yang sama (kode sementara atau akun pindahan).
export function oldMasterCode(person: GeniusPerson, sameUser: GeniusPerson[], masterCodes: Set<string>): string | null {
  const candidates = [person.tempCode, ...sameUser.filter((x) => x.code !== person.code).map((x) => x.code)];
  return candidates.find((c): c is string => !!c && masterCodes.has(c)) ?? null;
}
