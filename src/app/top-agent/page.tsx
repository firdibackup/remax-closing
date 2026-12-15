import type { Metadata } from "next";
import { TopAgentBoard } from "@/components/top-agent-board";
import { loadTopAgents } from "@/lib/top-agent/data";

// Top Agent untuk umum (tanpa login, lihat isPublicPath): peringkat satu bulan terkunci (?bulan=YYYY-MM, bawaan bulan terakhir).
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Top Agent Indonesia | RE/MAX Indonesia",
  description: "Peringkat bulanan agen RE/MAX Indonesia.",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ bulan?: string | string[] }> };

export default async function TopAgentPage({ searchParams }: Props) {
  const { bulan } = await searchParams;
  const view = await loadTopAgents(typeof bulan === "string" ? bulan : undefined);
  if (!view) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#071426] p-6 text-center text-white">
        <div><h1 className="text-2xl font-bold">Belum ada peringkat</h1><p className="mt-2 text-[#d9e6fa]">Peringkat tampil setelah periode closing pertama terkunci.</p></div>
      </main>
    );
  }
  return <TopAgentBoard view={view} />;
}
