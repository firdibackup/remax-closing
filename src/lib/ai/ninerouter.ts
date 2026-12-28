import "server-only";
import { completionText } from "@/lib/ai/completion";
import { parseSearch, type WebSource } from "@/lib/ai/web";

// Panggil AI lewat 9router (gateway chat-completions milik Firdi). Env: NINEROUTER_BASE_URL (…/v1), NINEROUTER_API_KEY, NINEROUTER_MODEL.
// Semua kegagalan dilempar sebagai AiError dengan pesan yang aman ditampilkan ke pengguna (tanpa kunci atau isi respons).
const TIMEOUT_MS = 60_000;
export const AI_DOWN = "AI sedang tidak tersedia. Coba lagi beberapa menit lagi.";

export class AiError extends Error {}

export const aiConfigured = () => !!(process.env.NINEROUTER_BASE_URL && process.env.NINEROUTER_API_KEY && process.env.NINEROUTER_MODEL);

// Web search 9router (POST /v1/search). Env tambahan: NINEROUTER_SEARCH_MODEL (mis. "ag"). Kosong = fitur web mati.
const SEARCH_TIMEOUT_MS = 15_000;
export const searchConfigured = () => aiConfigured() && !!process.env.NINEROUTER_SEARCH_MODEL;

export async function searchWeb(query: string, max = 5): Promise<WebSource[]> {
  const base = process.env.NINEROUTER_BASE_URL, key = process.env.NINEROUTER_API_KEY, model = process.env.NINEROUTER_SEARCH_MODEL;
  if (!base || !key || !model) throw new Error("search not configured");
  const url = new URL(`${base.replace(/\/$/, "")}/search`);
  if (url.protocol !== "https:") throw new Error("search url not https");
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, query, search_type: "web", max_results: max }),
    redirect: "error",
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`search status ${res.status}`);
  return parseSearch(await res.json(), max);
}

export async function askAi(system: string, user: string): Promise<string> {
  const base = process.env.NINEROUTER_BASE_URL, key = process.env.NINEROUTER_API_KEY, model = process.env.NINEROUTER_MODEL;
  if (!base || !key || !model) throw new AiError("Layanan AI belum diatur.");
  const url = new URL(`${base.replace(/\/$/, "")}/chat/completions`);
  if (url.protocol !== "https:") throw new AiError("Alamat AI harus HTTPS.");
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, temperature: 0.2, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.error("[ai] fetch", e instanceof Error ? e.name : e);
    throw new AiError(e instanceof Error && e.name === "TimeoutError" ? "AI terlalu lama menjawab (lebih dari 60 detik). Coba lagi." : AI_DOWN);
  }
  if (!res.ok) {
    console.error("[ai] status", res.status);
    throw new AiError(AI_DOWN);
  }
  try {
    return completionText(res.headers.get("content-type"), await res.text());
  } catch (e) {
    console.error("[ai] parse", e instanceof Error ? e.message : e);
    throw new AiError(e instanceof Error && e.message === "Respons AI kosong." ? "AI tidak memberi jawaban. Coba lagi." : AI_DOWN);
  }
}
