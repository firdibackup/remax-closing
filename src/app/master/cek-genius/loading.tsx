import { PageSkeleton } from "@/components/page-skeleton";

// Cek ke Genius membaca semua akun agen Genius (±5 request), bisa beberapa detik.
export default function Loading() {
  return <PageSkeleton kpis={4} rows={8} label="Membandingkan dengan Genius…" />;
}
