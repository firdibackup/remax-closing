import { LlcForm } from "@/components/llc-form";
import { PageHeader } from "@/components/ui";
import { listLlcUploads } from "@/lib/llc/service";

// Laporan REMAX LLC (YTDStatUpload): bantu isi kolom statistik dari data closing. Tidak menulis data closing.
export const dynamic = "force-dynamic";

export default async function LlcPage() {
  const saved = await listLlcUploads();
  return (
    <main className="mx-auto max-w-[1400px] p-6">
      <PageHeader eyebrow="Laporan · REMAX LLC" title="Laporan REMAX LLC"
        desc="Upload file YTDStatUpload dari REMAX LLC, sistem mengisi COMMISSIONAMOUNT, LISTING, LISTINGAMOUNT, SALE, dan SALEAMOUNT dari data closing, lalu unduh untuk di-upload kembali ke LLC." />
      <LlcForm saved={saved} />
    </main>
  );
}
