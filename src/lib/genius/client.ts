import "server-only";

import type {
  GeniusClosing,
  GeniusEmployee,
  GeniusEmployeeHit,
  GeniusEnvelope,
  GeniusPaged,
} from "@/lib/genius/types";
import { toPerson } from "@/lib/genius/agent-diff";

// Server-only: kredensial Genius hanya dibaca dari environment server, tidak pernah ke browser.
// Login memakai POST /auth/signin lalu token Bearer dipakai untuk request berikutnya.
// Jika 401, token dibuat ulang sekali (PLAN §3.1, §11).

const DEFAULT_BASE_URL = "https://remax-api-dev.wish.co.id";
const REQUEST_TIMEOUT_MS = 60_000;
// Browser-like UA: Swagger/API menolak UA default Python dengan 403 (swagger-access.md).
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36";

export class GeniusError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
    this.name = "GeniusError";
  }
}

type Credentials = { baseUrl: string; email: string; password: string };

function readCredentials(): Credentials {
  const email = process.env.GENIUS_EMAIL;
  const password = process.env.GENIUS_PASSWORD;
  if (!email || !password) {
    throw new Error("GENIUS_EMAIL / GENIUS_PASSWORD belum di-set di environment server.");
  }
  return {
    baseUrl: (process.env.GENIUS_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/$/, ""),
    email,
    password,
  };
}

let cachedToken: string | null = null;

async function signIn(creds: Credentials): Promise<string> {
  const res = await fetch(`${creds.baseUrl}/auth/signin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({ email: creds.email, password: creds.password }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new GeniusError("Login Genius gagal", res.status, await res.text());
  }
  const json = (await res.json()) as GeniusEnvelope<{ token: string }>;
  const token = json.payload?.token;
  if (!token) throw new GeniusError("Respons login tanpa token", res.status, "");
  return token;
}

async function getToken(creds: Credentials, force = false): Promise<string> {
  if (!force && cachedToken) return cachedToken;
  cachedToken = await signIn(creds);
  return cachedToken;
}

async function geniusGet<T>(path: string, query: Record<string, string>): Promise<T> {
  const creds = readCredentials();
  const url = new URL(`${creds.baseUrl}${path}`);
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));

  const send = (token: string) =>
    fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

  let res = await send(await getToken(creds));
  if (res.status === 401) {
    res = await send(await getToken(creds, true));
  }
  if (!res.ok) {
    throw new GeniusError(`Genius ${path} gagal`, res.status, await res.text());
  }
  return (await res.json()) as T;
}

// Cari closing persis per closingCode (mis. C26F31001/0170) beserta semua invoice-nya.
export async function findClosingByCode(closingCode: string): Promise<GeniusClosing | null> {
  const code = closingCode.trim().toUpperCase();
  const json = await geniusGet<GeniusEnvelope<GeniusPaged<GeniusClosing>>>("/closings", {
    search: code,
    includeData: "invoice",
  });
  const results = json.payload?.results ?? [];
  return results.find((c) => c.closingCode === code) ?? null;
}

// Agen per employeeCode (mis. A24277). search= juga mencocokkan nama, jadi kode dicocokkan persis.
export async function findEmployeeByCode(employeeCode: string): Promise<GeniusEmployee | null> {
  const code = employeeCode.trim().toUpperCase();
  const json = await geniusGet<GeniusEnvelope<GeniusPaged<GeniusEmployee>>>("/employees", { search: code, limit: "10", includeData: "office" });
  return (json.payload?.results ?? []).find((e) => e.employeeCode?.toUpperCase() === code) ?? null;
}

// Akun Genius lain milik orang yang sama (userId sama), dicari lewat nama; untuk agen pindah kantor dengan kode baru.
export async function employeesOfUser(userId: string, nameHint: string): Promise<GeniusEmployee[]> {
  const search = nameHint.trim().split(/s+/)[0] ?? "";
  if (!userId || search.length < 2) return [];
  const json = await geniusGet<GeniusEnvelope<GeniusPaged<GeniusEmployee>>>("/employees", { search, limit: "50", includeData: "office" });
  return (json.payload?.results ?? []).filter((e) => e.userId === userId);
}

// Semua akun agen Genius (±2.200) untuk Cek ke Genius di Master Agen. Tanpa includeData=office (lebih cepat dan
// tidak melewatkan akun tanpa relasi kantor); kantor dicocokkan lewat officeId dari GET /offices.
// payload.count Genius = jumlah di halaman itu (bukan total), jadi halaman diambil per kelompok paralel sampai ada yang tidak penuh.
const EMPLOYEE_PAGE = 500;
const EMPLOYEE_BATCH = 4;
const EMPLOYEE_MAX_PAGES = 20;
type GeniusOfficeRow = { officeId: string; officeCode: string | null; officeName: string | null };
export async function listAllEmployees(): Promise<GeniusEmployee[]> {
  const page = (i: number) => geniusGet<GeniusEnvelope<GeniusPaged<GeniusEmployee>>>("/employees", { limit: String(EMPLOYEE_PAGE), offset: String(i * EMPLOYEE_PAGE) });
  const officesReq = geniusGet<GeniusEnvelope<GeniusPaged<GeniusOfficeRow>>>("/offices", { limit: "1000" });
  const rows: GeniusEmployee[] = [];
  for (let start = 0; ; start += EMPLOYEE_BATCH) {
    if (start >= EMPLOYEE_MAX_PAGES) throw new Error("Daftar agen Genius melebihi batas halaman; naikkan EMPLOYEE_MAX_PAGES.");
    const batch = await Promise.all(Array.from({ length: EMPLOYEE_BATCH }, (_, i) => page(start + i)));
    const lists = batch.map((j) => j.payload?.results ?? []);
    const shortAt = lists.findIndex((l) => l.length < EMPLOYEE_PAGE);
    rows.push(...(shortAt < 0 ? lists : lists.slice(0, shortAt + 1)).flat());
    if (shortAt >= 0) break;
  }
  const officeById = new Map(((await officesReq).payload?.results ?? []).map((o) => [o.officeId, o]));
  return rows.map((e) => {
    const o = e.officeId ? officeById.get(e.officeId) : undefined;
    return o ? { ...e, office: { officeCode: o.officeCode, officeName: o.officeName } } : e;
  });
}

// Cari agen (kode atau satu kata nama; nama lengkap sering tidak ketemu). Maks. 10, hanya field non-pribadi.
export async function searchEmployees(q: string): Promise<GeniusEmployeeHit[]> {
  const search = q.trim().replace(/\s+/g, " ");
  if (search.length < 2) return [];
  const json = await geniusGet<GeniusEnvelope<GeniusPaged<GeniusEmployee>>>("/employees", { search, limit: "10", includeData: "office" });
  return (json.payload?.results ?? []).flatMap((e) => (e.employeeCode ? [{
    employeeCode: e.employeeCode.toUpperCase(),
    // Nama depan/tengah/belakang lebih bisa dipercaya daripada kolom nama (kasus A26290).
    name: toPerson(e)?.fullName || e.user?.name || null,
    nickName: e.user?.nickName ?? null,
    status: e.status,
    officeCode: e.office?.officeCode ?? null,
    officeName: e.office?.officeName ?? null,
  }] : []));
}
