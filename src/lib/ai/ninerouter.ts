import "server-only";
import { completionText } from "@/lib/ai/completion";

// Panggil AI lewat 9router (gateway chat-completions milik Firdi). Env: NINEROUTER_BASE_URL (…/v1), NINEROUTER_API_KEY, NINEROUTER_MODEL.
const TIMEOUT_MS = 90_000;

export const aiConfigured = () => !!(process.env.NINEROUTER_BASE_URL && process.env.NINEROUTER_API_KEY && process.env.NINEROUTER_MODEL);

export async function askAi(system: string, user: string): Promise<string> {
  const base = process.env.NINEROUTER_BASE_URL, key = process.env.NINEROUTER_API_KEY, model = process.env.NINEROUTER_MODEL;
  if (!base || !key || !model) throw new Error("Layanan AI belum diatur.");
  const url = new URL(`${base.replace(/\/$/, "")}/chat/completions`);
  if (url.protocol !== "https:") throw new Error("Alamat AI harus HTTPS.");
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, temperature: 0.2, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Layanan AI gagal merespons (${res.status}).`);
  return completionText(res.headers.get("content-type"), await res.text());
}
