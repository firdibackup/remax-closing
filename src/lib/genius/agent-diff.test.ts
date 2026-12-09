import { test } from "node:test";
import assert from "node:assert/strict";
import { diffAgent, nameInconsistent, oldMasterCode, toPerson, type GeniusPerson, type MasterAgent } from "./agent-diff.ts";

const rico = toPerson({
  employeeCode: "A26290", tempEmployeeCode: "A26300T", userId: "U-RICO", status: "ACTIVE", createdAt: "2026-08-06T03:00:00Z",
  user: { name: "Debby Indrawati Permatasari", firstName: "Fendy", middleName: "Rico", lastName: "Sujono", nickName: "RICO" },
  office: { officeCode: "F21055", officeName: "HARVEST" }, employeeRole: [{ actionRemark: null }],
})!;
const master = (o: Partial<MasterAgent>): MasterAgent => ({ id: "x", code: "A1", name: "", fullName: null, sheetName: null, aliases: [], status: "aktif", officeCode: "F21055", officeName: "HARVEST", ...o });
const debby = master({ id: "d", code: "A26277", name: "DEBBY", fullName: "DEBBY INDRAWATI P", officeCode: "F21050", officeName: "MAXIMA" });

test("A26290: kolom nama Genius berisi nama orang lain → tidak konsisten", () => {
  assert.equal(rico.fullName, "Fendy Rico Sujono");
  assert.equal(nameInconsistent(rico), true);
  const ok = toPerson({ employeeCode: "A2", status: "ACTIVE", user: { name: "Tiffany Belinda", firstName: "Tiffany", lastName: "Belinda", nickName: "TIFFANY" } })!;
  assert.equal(nameInconsistent(ok), false);
});

test("master berisi nama Debby untuk A26290 → beda nama, usul nama Rico, sebut agen mirip A26277", () => {
  const d = diffAgent(master({ code: "A26290", name: "Debby Indrawati Permatasari", fullName: "Debby Indrawati Permatasari" }), rico, { others: [debby] });
  assert.deepEqual(d.map((x) => x.field), ["nama"]);
  assert.deepEqual(d[0].propose, { name: "RICO", fullName: "FENDY RICO SUJONO" });
  assert.match(d[0].note, /A26277/);
  assert.match(d[0].adminMessage ?? "", /A26290/);
});

test("master sudah benar (RICO) tapi Genius masih salah → hanya info untuk admin kantor", () => {
  const d = diffAgent(master({ code: "A26290", name: "RICO", fullName: "FENDY RICO SUJONO" }), rico, { others: [debby] });
  assert.deepEqual(d.map((x) => x.field), ["genius"]);
  assert.ok(d[0].adminMessage);
});

test("pindah kantor dari Genius (akun dibuat dari transfer) → usul tanggal efektif = tanggal akun (WIB)", () => {
  const p = toPerson({ employeeCode: "A26277", status: "ACTIVE", createdAt: "2026-07-31T07:37:26Z", user: { name: "DEBBY INDRAWATI P", firstName: "DEBBY", lastName: "INDRAWATI P", nickName: "DEBBY" }, office: { officeCode: "F21055", officeName: "HARVEST" }, employeeRole: [{ actionRemark: "Auto created from transfer" }] })!;
  const d = diffAgent(debby, p, { others: [] });
  assert.deepEqual(d.map((x) => x.field), ["kantor"]);
  assert.equal(d[0].propose.officeCode, "F21055");
  assert.equal(d[0].propose.effective, "2026-07-31");
});

test("status: resign di master tapi aktif di Genius; tidak ada di Genius → usul resign", () => {
  const p: GeniusPerson = { ...rico, name: "Fendy Rico Sujono" };
  assert.deepEqual(diffAgent(master({ code: "A26290", name: "RICO", fullName: "FENDY RICO SUJONO", status: "resign" }), p, { others: [] }).map((x) => x.propose.status), ["aktif"]);
  assert.deepEqual(diffAgent(master({ code: "A9" }), null, { others: [] }).map((x) => x.propose.status), ["resign"]);
  assert.deepEqual(diffAgent(master({ code: "A9", status: "resign" }), null, { others: [] }), []);
});

test("akun lama TRANSFERED dengan akun baru orang yang sama → usul ganti kode", () => {
  const old = toPerson({ employeeCode: "A23D17", userId: "U-D", status: "TRANSFERED", user: { name: "DEBBY INDRAWATI P" }, office: { officeCode: "F21050", officeName: "MAXIMA" } })!;
  const neu = toPerson({ employeeCode: "A26277", userId: "U-D", status: "ACTIVE", createdAt: "2026-07-31T07:37:26Z", user: { name: "DEBBY INDRAWATI P" }, office: { officeCode: "F21055", officeName: "HARVEST" } })!;
  const d = diffAgent(master({ code: "A23D17", name: "DEBBY", fullName: "DEBBY INDRAWATI P", officeCode: "F21050" }), old, { others: [], sameUser: [old, neu] });
  assert.deepEqual(d.map((x) => [x.field, x.propose.code]), [["kode", "A26277"]]);
  assert.equal(oldMasterCode(neu, [old, neu], new Set(["A23D17"])), "A23D17");
  assert.equal(oldMasterCode(rico, [], new Set(["A26300T"])), "A26300T");
  assert.equal(oldMasterCode(rico, [], new Set(["B1"])), null);
});

test("kantor beda tapi satu induk (satelit) → bukan beda kantor", () => {
  const p = toPerson({ employeeCode: "A7", status: "ACTIVE", user: { name: "ERLLY ANG", firstName: "ERLLY", lastName: "ANG" }, office: { officeCode: "F31001", officeName: "EAGLE" } })!;
  const m = master({ code: "A7", name: "ERLLY", fullName: "ERLLY ANG", officeCode: "F31002", officeName: "EAGLE_PAKUWON", officeInduk: "EAGLE" });
  assert.deepEqual(diffAgent(m, p, { others: [], indukOfCode: new Map([["F31001", new Set(["EAGLE"])]]) }), []);
  assert.deepEqual(diffAgent(m, p, { others: [], indukOfCode: new Map([["F31001", new Set(["LAIN"])]]) }).map((x) => x.field), ["kantor"]);
});

test("nama sedikit beda (masih ada kata yang sama) tidak dianggap beda", () => {
  const p = toPerson({ employeeCode: "A5", status: "ACTIVE", user: { name: "Linawaty", firstName: "Linawaty", nickName: "LINA" }, office: { officeCode: "F21055", officeName: "HARVEST" } })!;
  assert.deepEqual(diffAgent(master({ code: "A5", name: "LINA", fullName: "LINAWATI" }), p, { others: [] }), []);
});
