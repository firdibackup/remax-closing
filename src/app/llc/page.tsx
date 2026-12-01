import { LlcForm } from "@/components/llc-form";
import { PageHeader } from "@/components/ui";

// Laporan REMAX LLC (YTDStatUpload): bantu isi kolom statistik dari data closing. Tidak menulis data closing.
export const dynamic = "force-dynamic";

export default function LlcPage() {
  return (
    <main className="mx-auto max-w-[1400px] p-6">
      <PageHeader eyebrow="Laporan · REMAX LLC" title="Laporan REMAX LLC"
        desc="Upload file YTDStatUpload dari REMAX LLC, sistem mengisi COMMISSIONAMOUNT, LISTING, LISTINGAMOUNT, SALE, dan SALEAMOUNT dari data closing, lalu unduh untuk di-upload kembali ke LLC." />
      <LlcForm />
    </main>
  );
}
