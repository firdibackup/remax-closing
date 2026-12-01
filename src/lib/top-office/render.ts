import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { parse, type Font } from "opentype.js";
import spec from "@/lib/top-office/assets/top5office.json";
import { fitFontSize } from "@/lib/top-ma/format";

// Poster Top 5 Office (7219×3748) dari template desainer "Template Layout Top 5 Office" (layout-spec.json → top5office.json).
// Urutan layer: background → foto BO → medali → plat (logo RE/MAX sudah di plat) → teks. Slot = peringkat 1–5.
// Nama kantor rata kiri (Arimo Bold), bulan rata tengah (Montserrat Regular). Teks jadi path supaya lebar bisa diukur.

const OWN = path.join(process.cwd(), "src/lib/top-office/assets");
const SHARED = path.join(process.cwd(), "src/lib/top-ma/assets"); // Montserrat & foto placeholder sama persis dengan template Top MA

type Box = { x: number; y: number; w: number; h: number };
type TextSpec = { x: number; y: number; anchor: "start" | "middle"; fontSize: number; maxWidth: number; color: string; letterSpacing?: number };
type SlotSpec = { rank: number; photo: Box; clip: Box; fade: { y0: number; y1: number; minOpacity: number }; medal: Box & { href: string }; plate: Box & { href: string }; office: TextSpec };
type Spec = { canvas: { width: number; height: number }; background: string; month: TextSpec; slots: SlotSpec[] };
const SPEC = spec as Spec;
export const OFFICE_SLOTS = SPEC.slots.length;
export const officeCanvas = SPEC.canvas;

export type OfficeSlot = { office: string; photo: Buffer | null };
export type OfficePosterInput = { month: string; slots: OfficeSlot[] }; // slots[i] = peringkat i+1

type Assets = { arimo: Font; montserrat: Font; files: Map<string, string> };
let assets: Assets | null = null;

const dataUri = (buf: Buffer, mime: string) => `data:${mime};base64,${buf.toString("base64")}`;
const mimeOf = (p: string) => (p.endsWith(".png") ? "image/png" : "image/jpeg");
function font(file: string): Font {
  const b = readFileSync(file);
  return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}

function loadAssets(): Assets {
  if (assets) return assets;
  const hrefs = [SPEC.background, ...SPEC.slots.flatMap((s) => [s.medal.href, s.plate.href])];
  const files = new Map(hrefs.map((h) => [h, dataUri(readFileSync(path.join(OWN, h.replace(/^assets\//, ""))), mimeOf(h))]));
  files.set("placeholder", dataUri(readFileSync(path.join(SHARED, "photo-placeholder.png")), "image/png"));
  assets = { arimo: font(path.join(OWN, "fonts/Arimo-Bold.ttf")), montserrat: font(path.join(SHARED, "fonts/Montserrat-Regular.ttf")), files };
  return assets;
}

// Teks di baseline y; anchor start = x tepi kiri, middle = x di tengah. Terlalu panjang → font dikecilkan sampai muat.
function textPath(f: Font, text: string, t: TextSpec): string {
  const clean = text.trim();
  if (!clean) return "";
  const spacing = t.letterSpacing ?? 0;
  const opts = (size: number) => ({ kerning: true, letterSpacing: spacing / size });
  const widthAt = (size: number) => f.getAdvanceWidth(clean, size, opts(size)) - spacing;
  const size = fitFontSize(t.fontSize, t.maxWidth, widthAt);
  const x = t.anchor === "middle" ? t.x - widthAt(size) / 2 : t.x;
  return `<path d="${f.getPath(clean, x, t.y, size, opts(size)).toPathData(1)}" fill="${t.color}"/>`;
}

export function buildOfficePosterSvg(input: OfficePosterInput): string {
  const a = loadAssets();
  const { width: W, height: H } = SPEC.canvas;
  const defs: string[] = [], photos: string[] = [], medals: string[] = [], plates: string[] = [];
  const texts = [textPath(a.montserrat, input.month, SPEC.month)];
  for (const [i, s] of SPEC.slots.entries()) {
    const slot = input.slots[i];
    if (!slot) continue; // kurang dari 5 office: slot kosong
    const id = s.rank;
    defs.push(`<clipPath id="clip-${id}"><rect x="${s.clip.x}" y="${s.clip.y}" width="${s.clip.w}" height="${s.clip.h}"/></clipPath>`);
    defs.push(`<linearGradient id="fg-${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${s.fade.y0}" x2="0" y2="${s.fade.y1}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="${s.fade.minOpacity}"/></linearGradient>`);
    defs.push(`<mask id="fade-${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#fg-${id})"/></mask>`);
    const href = slot.photo ? dataUri(slot.photo, "image/png") : a.files.get("placeholder")!;
    const p = s.photo;
    photos.push(`<g clip-path="url(#clip-${id})" mask="url(#fade-${id})"><image href="${href}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMin slice"/></g>`);
    medals.push(`<image href="${a.files.get(s.medal.href)}" x="${s.medal.x}" y="${s.medal.y}" width="${s.medal.w}" height="${s.medal.h}"/>`);
    plates.push(`<image href="${a.files.get(s.plate.href)}" x="${s.plate.x}" y="${s.plate.y}" width="${s.plate.w}" height="${s.plate.h}"/>`);
    texts.push(textPath(a.arimo, slot.office, s.office));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + `<defs>${defs.join("")}</defs><image href="${a.files.get(SPEC.background)}" x="0" y="0" width="${W}" height="${H}"/>`
    + `<g>${photos.join("")}</g><g>${medals.join("")}</g><g>${plates.join("")}</g><g>${texts.join("")}</g></svg>`;
}

// Poster penuh (PNG/JPG 7219×3748) atau pratinjau kecil (lebar `width`).
export async function renderOfficePoster(input: OfficePosterInput, opts: { format: "png" | "jpg"; width?: number }): Promise<Buffer> {
  const svg = buildOfficePosterSvg(input);
  const density = opts.width && opts.width < SPEC.canvas.width ? (72 * opts.width) / SPEC.canvas.width : 72;
  const img = sharp(Buffer.from(svg), { density, limitInputPixels: false, unlimited: true });
  return opts.format === "jpg" ? img.flatten({ background: "#ffffff" }).jpeg({ quality: 92, mozjpeg: true }).toBuffer() : img.png({ compressionLevel: 6 }).toBuffer();
}
