import { test } from "node:test";
import assert from "node:assert/strict";
import { isMapsUrl } from "./maps-url.ts";

test("link Maps: bentuk yang dibagikan Google Maps diterima", () => {
  for (const u of [
    "https://www.google.com/maps?cid=18070314946650899469",
    "https://www.google.com/maps/search/?api=1&query=Villa%20Melati%20Mas",
    "https://www.google.com/maps/place/REMAX/@-6.2,106.8,17z",
    "https://maps.google.com/?q=-6.2,106.8",
    "https://maps.app.goo.gl/AbC123",
    "https://goo.gl/maps/AbC123",
  ]) assert.equal(isMapsUrl(u), true, u);
});

test("link Maps: skema lain, situs lain, dan domain tiruan ditolak", () => {
  for (const u of [
    "", "Jl. Musi No.14", "javascript:alert(1)", "http://www.google.com/maps?cid=1", "https://www.google.com/search?q=remax",
    "https://google.com.evil.id/maps", "https://evil.id/maps?x=google.com", "https://www.google.com@evil.id/maps", "https://maps.app.goo.gl/",
  ]) assert.equal(isMapsUrl(u), false, u);
});
