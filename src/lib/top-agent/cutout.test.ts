import { test } from "node:test";
import assert from "node:assert/strict";
import { cutPlainBackground } from "./cutout.ts";

const W = 40, H = 40;
const img = (at: (x: number, y: number) => [number, number, number]) => {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set([...at(x, y), 255], (y * W + x) * 4);
  return d;
};
const alpha = (d: Uint8Array, x: number, y: number) => d[(y * W + x) * 4 + 3];
const inBody = (x: number, y: number) => x >= 10 && x < 30 && y >= 8;

test("latar putih dihapus, kemeja putih di dalam jas tetap", () => {
  const out = cutPlainBackground(img((x, y) => (inBody(x, y) && !(x > 17 && x < 22 && y > 20 && y < 30) ? [20, 25, 60] : [248, 248, 248])), W, H)!;
  assert.equal(alpha(out, 2, 2), 0);
  assert.equal(alpha(out, 15, 20), 255);
  assert.equal(alpha(out, 19, 25), 255);
});

test("latar gelap atau tidak seragam tidak disentuh", () => {
  assert.equal(cutPlainBackground(img(() => [40, 60, 90]), W, H), null);
  assert.equal(cutPlainBackground(img((x) => (x < 20 ? [250, 250, 250] : [190, 210, 250])), W, H), null);
});
