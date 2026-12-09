import "server-only";

import { employeesOfUser, findEmployeeByCode, listAllEmployees } from "@/lib/genius/client";
import { diffAgent, nameInconsistent, nameTwin, oldMasterCode, proposedNames, toPerson, type AgentDiff, type GeniusPerson, type MasterAgent } from "@/lib/genius/agent-diff";
import { supabaseClosingAdmin } from "@/lib/supabase/client";

// Tinjau perbedaan data agen master vs Genius (Input Closing ID & Master → Cek ke Genius).
// Sistem hanya membaca Genius; perbaikan di Genius tetap lewat admin kantor.
// "Abaikan" disimpan sebagai JSON di Storage (bucket privat agent-review, ignored.json), tanpa tabel baru:
// kunci "<kode>:<kolom>" → tanda tangan nilai Genius saat diabaikan. Kalau Genius berubah, perbedaan muncul lagi.

const BUCKET = "agent-review";
const IGNORED_PATH = "ignored.json";
const MAX_JSON_BYTES = 1024 * 1024;

export type ReviewItem = { agentId: string; code: string; name: string; diffs: AgentDiff[] };
export type OfficeOpt = { id: string; office_code: string; cabang_name: string };
// Agen dari closing yang belum ada di master: isian awal dari Genius + peringatan.
export type NewAgentHint = { code: string; name: string; fullName: string; warnings: string[]; oldCode: { code: string; agentId: string; name: string } | null };

const storage = () => supabaseClosingAdmin().storage.from(BUCKET);
const ignoreKey = (code: string, field: string) => `${code}:${field}`;

export async function loadIgnored(): Promise<Record<string, string>> {
  const { data, error } = await storage().download(IGNORED_PATH);
  if (error || !data) return {}; // belum pernah ada yang diabaikan
  try {
    return JSON.parse(await data.text()) as Record<string, string>;
  } catch {
    return {};
  }
}

export async function ignoreDiff(code: string, field: string, sig: string): Promise<void> {
  const next = { ...(await loadIgnored()), [ignoreKey(code, field)]: sig };
  const upload = () => storage().upload(IGNORED_PATH, new Blob([JSON.stringify(next)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  let { error } = await upload();
  if (error && /bucket not found/i.test(error.message)) {
    const made = await supabaseClosingAdmin().storage.createBucket(BUCKET, { public: false, allowedMimeTypes: ["application/json"], fileSizeLimit: MAX_JSON_BYTES });
    if (made.error && !/already exists/i.test(made.error.message)) throw new Error(`Gagal membuat penyimpanan: ${made.error.message}`);
    ({ error } = await upload());
  }
  if (error) throw new Error(`Gagal menyimpan: ${error.message}`);
}

type AgentRow = { id: string; employee_code: string; name: string; full_name: string | null; sheet_name: string | null; aliases: string[] | null; status: string };
type AsgRow = { agent_id: string; office_id: string; start_date: string };

export async function loadMasterAgents(): Promise<{ agents: MasterAgent[]; offices: OfficeOpt[]; indukOfCode: Map<string, Set<string>> }> {
  const db = supabaseClosingAdmin();
  const [ag, asg, of] = await Promise.all([
    db.from("agents").select("id,employee_code,name,full_name,sheet_name,aliases,status").limit(5000),
    db.from("agent_assignments").select("agent_id,office_id,start_date").is("end_date", null).limit(10000),
    db.from("offices").select("id,office_code,cabang_name,induk_name,status").order("cabang_name").limit(1000),
  ]);
  for (const r of [ag, asg, of]) if (r.error) throw new Error(`Gagal baca master: ${r.error.message}`);
  // Semua kantor untuk kantor saat ini (termasuk yang sudah tutup); tujuan pindah hanya kantor aktif.
  const all = (of.data ?? []) as (OfficeOpt & { status: string; induk_name: string })[];
  const indukOfCode = new Map<string, Set<string>>();
  for (const o of all) if (o.office_code) indukOfCode.set(o.office_code, (indukOfCode.get(o.office_code) ?? new Set()).add(o.induk_name));
  const officeById = new Map(all.map((o) => [o.id, o]));
  const offices = all.filter((o) => o.status === "aktif").map(({ id, office_code, cabang_name }) => ({ id, office_code, cabang_name }));
  const current = new Map<string, AsgRow>();
  for (const a of (asg.data ?? []) as AsgRow[]) if (!current.has(a.agent_id) || current.get(a.agent_id)!.start_date < a.start_date) current.set(a.agent_id, a);
  const agents = ((ag.data ?? []) as AgentRow[]).map((a): MasterAgent => {
    const o = officeById.get(current.get(a.id)?.office_id ?? "");
    return { id: a.id, code: a.employee_code.toUpperCase(), name: a.name, fullName: a.full_name, sheetName: a.sheet_name, aliases: a.aliases ?? [], status: a.status, officeCode: o?.office_code ?? null, officeName: o?.cabang_name ?? null, officeInduk: o?.induk_name ?? null };
  });
  return { agents, offices, indukOfCode };
}

function review(m: MasterAgent, person: GeniusPerson | null, others: MasterAgent[], sameUser: GeniusPerson[], ignored: Record<string, string>, indukOfCode: Map<string, Set<string>>): ReviewItem | null {
  const diffs = diffAgent(m, person, { others, sameUser, indukOfCode }).filter((d) => ignored[ignoreKey(m.code, d.field)] !== d.sig);
  return diffs.length ? { agentId: m.id, code: m.code, name: m.fullName || m.name, diffs } : null;
}

// Semua agen master (Master → Cek ke Genius).
export async function reviewAllAgents(): Promise<{ items: ReviewItem[]; offices: OfficeOpt[]; geniusCount: number }> {
  const [{ agents, offices, indukOfCode }, employees, ignored] = await Promise.all([loadMasterAgents(), listAllEmployees(), loadIgnored()]);
  const people = employees.map(toPerson).filter((p): p is GeniusPerson => !!p);
  const byCode = new Map(people.map((p) => [p.code, p]));
  const byUser = new Map<string, GeniusPerson[]>();
  for (const p of people) if (p.userId) byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), p]);
  const items = agents.flatMap((m) => {
    const p = byCode.get(m.code) ?? null;
    const r = review(m, p, agents, p?.userId ? byUser.get(p.userId) ?? [] : [], ignored, indukOfCode);
    return r ? [r] : [];
  });
  return { items, offices, geniusCount: people.length };
}

// Agen dalam closing yang sedang ditarik (Input Closing ID). Gagal baca Genius tidak menghalangi input.
export async function reviewAgentCodes(codes: string[]): Promise<{ items: ReviewItem[]; newAgents: NewAgentHint[]; offices: OfficeOpt[] }> {
  const unique = [...new Set(codes.map((c) => c.toUpperCase()).filter(Boolean))];
  if (!unique.length) return { items: [], newAgents: [], offices: [] };
  const [{ agents, offices, indukOfCode }, ignored] = await Promise.all([loadMasterAgents(), loadIgnored()]);
  const byCode = new Map(agents.map((a) => [a.code, a]));
  const masterCodes = new Set(byCode.keys());
  const items: ReviewItem[] = [];
  const newAgents: NewAgentHint[] = [];
  await Promise.all(unique.map(async (code) => {
    const e = await findEmployeeByCode(code).catch(() => null);
    const person = e ? toPerson(e) : null;
    if (!person) return; // tidak terbaca: tidak ada yang bisa dibandingkan
    const m = byCode.get(code);
    const needsSameUser = person.status === "TRANSFERED" || !m;
    const sameUser = needsSameUser && person.userId
      ? (await employeesOfUser(person.userId, person.nickName || person.fullName).catch(() => [])).map(toPerson).filter((p): p is GeniusPerson => !!p)
      : [];
    if (m) {
      const r = review(m, person, agents, sameUser, ignored, indukOfCode);
      if (r) items.push(r);
      return;
    }
    const names = proposedNames(person);
    const twin = nameTwin(person, null, agents);
    const old = oldMasterCode(person, sameUser, masterCodes);
    const oldAgent = old ? byCode.get(old)! : null;
    newAgents.push({
      code, ...names,
      warnings: [
        ...(nameInconsistent(person) ? [`Kolom nama di Genius "${person.name}" tidak cocok dengan nama depan/belakang "${person.fullName}" (panggilan ${person.nickName || "-"}). Isian di bawah memakai nama depan/belakang; minta admin kantor membetulkan Genius.`] : []),
        ...(twin ? [`Nama "${person.name}" mirip agen lain di master: ${twin.code} ${twin.fullName || twin.name}. Pastikan bukan orang yang sama.`] : []),
      ],
      oldCode: oldAgent ? { code: oldAgent.code, agentId: oldAgent.id, name: oldAgent.fullName || oldAgent.name } : null,
    });
  }));
  items.sort((a, b) => a.code.localeCompare(b.code));
  return { items, newAgents, offices };
}
