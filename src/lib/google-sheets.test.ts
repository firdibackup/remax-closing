import { test } from "node:test";
import assert from "node:assert/strict";
import { driveUploadBody, sheetTitle } from "./google-sheets.ts";

test("judul sheet tanpa .xlsx; body multipart minta konversi ke Google Sheet", async () => {
  assert.equal(sheetTitle("Data 2026 - November.xlsx"), "Data 2026 - November");
  assert.equal(sheetTitle(".xlsx"), "Laporan");
  const { body, contentType } = driveUploadBody("Data 2026.xlsx", new Blob(["XLSXBYTES"]), "B1");
  assert.equal(contentType, "multipart/related; boundary=B1");
  const text = await body.text();
  assert.match(text, /^--B1\r\nContent-Type: application\/json/);
  assert.ok(text.includes(`{"name":"Data 2026","mimeType":"application/vnd.google-apps.spreadsheet"}`));
  assert.ok(text.includes("spreadsheetml.sheet\r\n\r\nXLSXBYTES\r\n--B1--"));
});
