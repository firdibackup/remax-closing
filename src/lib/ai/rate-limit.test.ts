import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_LIMIT, AI_WINDOW_MS, allowAi } from "./rate-limit.ts";

test("allowAi: maksimal AI_LIMIT per menit per pengguna, lalu dibuka lagi", () => {
  const store = new Map<string, number[]>();
  for (let i = 0; i < AI_LIMIT; i++) assert.equal(allowAi("a@x", 1000 + i, store), true);
  assert.equal(allowAi("a@x", 2000, store), false);
  assert.equal(allowAi("b@x", 2000, store), true, "pengguna lain tidak ikut terkunci");
  assert.equal(allowAi("a@x", 1000 + AI_WINDOW_MS, store), true, "permintaan pertama sudah lewat satu menit");
});
