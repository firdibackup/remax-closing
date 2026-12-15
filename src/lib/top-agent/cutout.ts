// Foto profil berlatar polos terang → latar transparan, supaya foto menyatu dengan kartu podium (desain memakai foto cutout).
// Murni di atas piksel RGBA; hanya latar yang tersambung ke tepi atas/samping yang dihapus, jadi kemeja putih tetap utuh.

const CORNER = 0.06; // blok sudut untuk membaca warna latar
const MIN_LIGHT = 185;
const MAX_CORNER_DIFF = 40; // dua sudut atas harus sewarna
const NEAR = 34; // jarak warna yang pasti latar
const FAR = 78; // batas latar yang bergradasi halus
const STEP = 7; // beda antar piksel bertetangga di gradasi
const SOFT = 110; // tepi: makin jauh dari warna latar makin padat
const EDGE_PX = 2;
const MIN_CLEARED = 0.12;
const MAX_CLEARED = 0.85;

// null = latar tidak polos/terang, atau hasilnya tidak masuk akal (foto dipakai apa adanya).
export function cutPlainBackground(src: Uint8Array, w: number, h: number): Uint8Array | null {
  const block = Math.max(2, Math.round(Math.min(w, h) * CORNER));
  const mean = (x0: number) => {
    const s = [0, 0, 0];
    for (let y = 0; y < block; y++) for (let x = x0; x < x0 + block; x++) for (let c = 0; c < 3; c++) s[c] += src[(y * w + x) * 4 + c];
    return s.map((v) => v / (block * block));
  };
  const left = mean(0), right = mean(w - block);
  const gap = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]);
  if (Math.min(...left, ...right) < MIN_LIGHT || gap(left, 0, right, 0) > MAX_CORNER_DIFF) return null;
  const bg = left.map((v, c) => (v + right[c]) / 2);

  const clear = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const visit = (i: number, from: number) => {
    if (clear[i]) return;
    const d = gap(src, i * 4, bg, 0);
    if (d > NEAR && !(d < FAR && from >= 0 && gap(src, i * 4, src, from * 4) < STEP)) return;
    clear[i] = 1;
    queue[tail++] = i;
  };
  for (let x = 0; x < w; x++) visit(x, -1);
  for (let y = 0; y < h; y++) { visit(y * w, -1); visit(y * w + w - 1, -1); }
  while (head < tail) {
    const i = queue[head++], x = i % w;
    if (x > 0) visit(i - 1, i);
    if (x < w - 1) visit(i + 1, i);
    if (i >= w) visit(i - w, i);
    if (i < w * (h - 1)) visit(i + w, i);
  }
  const share = tail / (w * h);
  if (share < MIN_CLEARED || share > MAX_CLEARED) return null;

  const out = Uint8Array.from(src);
  for (let i = 0; i < w * h; i++) if (clear[i]) out[i * 4 + 3] = 0;
  // Piksel tepi bercampur warna latar: dibuat setengah transparan dan warna latarnya dikeluarkan (tanpa garis putih).
  for (let q = 0; q < tail; q++) {
    const i = queue[q], x = i % w, y = (i - x) / w;
    for (let dy = -EDGE_PX; dy <= EDGE_PX; dy++) for (let dx = -EDGE_PX; dx <= EDGE_PX; dx++) {
      const nx = x + dx, ny = y + dy, j = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || clear[j]) continue;
      const a = Math.min(1, gap(src, j * 4, bg, 0) / SOFT);
      if (a >= 1) continue;
      out[j * 4 + 3] = Math.round(a * 255);
      for (let c = 0; c < 3; c++) out[j * 4 + c] = Math.max(0, Math.min(255, (src[j * 4 + c] - (1 - a) * bg[c]) / Math.max(a, 0.05)));
    }
  }
  return out;
}
