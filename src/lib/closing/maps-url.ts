// Link lokasi kantor di master: hanya https ke Google Maps, karena langsung dipasang sebagai tombol.
const MAPS_HOST = /^(www\.|maps\.)?google\.(com|co\.id)$/;

export function isMapsUrl(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const u = new URL(raw);
  if (u.protocol !== "https:" || u.username || u.port) return false;
  if (u.hostname === "maps.app.goo.gl") return u.pathname.length > 1;
  if (u.hostname === "goo.gl") return u.pathname.startsWith("/maps/");
  return MAPS_HOST.test(u.hostname) && (u.hostname.startsWith("maps.") || /^\/maps(\/|$)/.test(u.pathname));
}
