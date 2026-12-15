import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublicPath } from "./auth.ts";

test("hanya Top Agent dan fotonya yang terbuka tanpa login", () => {
  for (const p of ["/top-agent", "/top-agent/foto/2026-11/1", "/top-agent/foto/2026-11/10"]) assert.ok(isPublicPath(p), p);
  for (const p of ["/", "/top-ma", "/top-agentx", "/top-agent/foto/2026-11/abc", "/top-agent/../master", "/top-ma/foto/1", "/x/top-agent"]) assert.ok(!isPublicPath(p), p);
});
