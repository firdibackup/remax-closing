import { loadTopAgentPhoto } from "@/lib/top-agent/data";

// Foto publik peringkat 1–10 di /top-agent (dibuka tanpa login di proxy.ts).
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ bulan: string; rank: string }> }) {
  const { bulan, rank } = await params;
  const img = await loadTopAgentPhoto(bulan, Number(rank), new URL(req.url).searchParams.get("v") ?? "");
  if (!img) return new Response("Foto tidak ada.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(img), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
