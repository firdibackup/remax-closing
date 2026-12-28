// Hasil web search 9router (POST /v1/search) → sumber ringkas untuk prompt AI dan daftar sumber di layar.
export type WebSource = { title: string; url: string; host: string; snippet: string; date: string | null };

const MAX_SNIPPET = 400;
const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");

export function parseSearch(body: unknown, max = 5): WebSource[] {
  const results = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) throw new Error("Respons pencarian tidak dikenal.");
  const out: WebSource[] = [];
  for (const r of results as Record<string, unknown>[]) {
    let u: URL;
    try { u = new URL(str(r?.url)); } catch { continue; }
    if ((u.protocol !== "https:" && u.protocol !== "http:") || out.some((s) => s.url === u.href)) continue;
    const snippet = (str(r.snippet) || str(r.content)).replace(/\s+/g, " ");
    out.push({
      title: str(r.title) || u.hostname,
      url: u.href,
      host: u.hostname.replace(/^www\./, ""),
      snippet: snippet.length > MAX_SNIPPET ? `${snippet.slice(0, MAX_SNIPPET)}…` : snippet,
      date: str(r.published_at).slice(0, 10) || null,
    });
    if (out.length === max) break;
  }
  return out;
}

// Kata kunci pencarian: hanya kota, kecamatan, dan tahun. Nama kantor dan agen tidak pernah dikirim ke mesin pencari.
export function webQuery(preset: string, free: string, kota: string, kecamatan: string[], year: number): string {
  const kec = kecamatan.slice(0, 3).join(" ");
  switch (preset) {
    case "turun": return `tren pasar properti jual sewa ${kota} ${year}`;
    case "area": return `perkembangan kawasan properti ${kec ? `${kec} ` : ""}${kota} ${year}`;
    case "sekota": return `pasar properti ${kota} ${year} permintaan harga`;
    case "kunjungan": return `kondisi pasar properti ${kota} ${year} peluang agen`;
    default: return `${free} properti ${kota} ${year}`.slice(0, 200);
  }
}

export function sourcesPrompt(sources: WebSource[]): string {
  return sources.map((s, i) => `[${i + 1}] ${s.title} (${s.host}${s.date ? `, ${s.date}` : ""})\n${s.snippet}`).join("\n\n");
}
