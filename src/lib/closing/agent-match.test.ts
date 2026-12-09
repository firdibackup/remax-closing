import { test } from "node:test";
import assert from "node:assert/strict";
import { agentMatcher, type MatchAgent } from "./agent-match.ts";

const a = (id: string, name: string, full_name: string, aliases: string[] = []): MatchAgent => ({ id, name, full_name, sheet_name: full_name, aliases });
// Kasus PREMIER: tiga agen berpanggilan DEVI.
const devi = a("jgc", "DEVI", "DEVI", ["Devi"]), asman = a("pik", "DEVI", "DEVI ASMAN"), devianty = a("hiro", "DEVI", "DEVIANTY HIDAYAT");
const agents = [devi, asman, devianty];

test("upload PREMIER_JGC (PT MPP): 'Devi' cocok ke DEVI (PREMIER_JGC), bukan ganda", () => {
  // Tidak ada DEVI yang terdaftar di PT MPP; DEVI & DEVI ASMAN sama-sama satu induk PREMIER → kunci kuat memilih DEVI.
  const match = agentMatcher(agents, { office: new Set(), group: new Set(["jgc", "pik"]) });
  assert.equal(match("Devi")?.id, "jgc");
  assert.equal(match("DEVI ASMAN")?.id, "pik");
});

test("agen kantor ini didahulukan, lalu satu induk", () => {
  const twins = [a("x", "ANDI", "ANDI WIJAYA"), a("y", "ANDI", "ANDI SANTOSO")];
  assert.equal(agentMatcher(twins, { office: new Set(["y"]), group: new Set(["x", "y"]) })("Andi")?.id, "y");
  assert.equal(agentMatcher(twins, { office: new Set(), group: new Set(["x"]) })("Andi")?.id, "x");
  assert.equal(agentMatcher(twins, { office: new Set(), group: new Set(["x", "y"]) })("Andi"), null); // tetap ganda → admin memilih
});

test("nama lengkap tanpa kata ganda tetap cocok", () => {
  assert.equal(agentMatcher([a("l", "LINA", "LINAWATY LINAWATY")], { office: new Set(), group: new Set() })("Linawaty")?.id, "l");
});
