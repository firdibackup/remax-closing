import { test } from "node:test";
import assert from "node:assert/strict";
import { completionText } from "./completion.ts";

test("jawaban JSON biasa", () => {
  assert.equal(completionText("application/json", JSON.stringify({ choices: [{ message: { content: "halo" } }] })), "halo");
});

test("jawaban SSE digabung, [DONE] diabaikan", () => {
  const body = ['data: {"choices":[{"delta":{"content":"ha"}}]}', "", 'data: {"choices":[{"delta":{"content":"lo"}}]}', "data: [DONE]"].join("\n");
  assert.equal(completionText("text/event-stream", body), "halo");
});

test("jawaban kosong jadi error", () => {
  assert.throws(() => completionText("application/json", JSON.stringify({ choices: [] })), /kosong/);
});
