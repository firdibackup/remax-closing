import { downloadPhoto } from "@/lib/top-ma/photos";
import { loadOfficePhotos, officeKey } from "@/lib/top-office/photos";

// Foto BO upload manual per office (thumbnail halaman poster Top 5 Office). ?induk=<office induk>. 404 = belum ada.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const induk = (new URL(req.url).searchParams.get("induk") ?? "").trim();
  if (!induk || induk.length > 100) return new Response("Office tidak valid.", { status: 400 });
  const photo = (await loadOfficePhotos()).get(officeKey(induk));
  if (!photo) return new Response("Foto belum ada.", { status: 404 });
  const png = await downloadPhoto(photo.path);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=60" } });
}
