import test from "node:test";
import assert from "node:assert/strict";
import { importId, prepareImport, applyImport } from "./business-import.mjs";

test("stable IDs link products and inventory independent of input order", () => {
  const rows = prepareImport({ source: "shop", records: [
    { type: "inventory", key: "stock", data: { product_key: "p1", available_quantity: 3 } },
    { type: "products", key: "p1", data: { name: "T-shirt" } }
  ] });
  assert.equal(rows[0].table, "products");
  assert.equal(rows[1].row.product_id, rows[0].row.id);
  assert.equal(rows[0].row.id, importId("shop", "products", "p1"));
  assert.notEqual(rows[0].row.id, importId("other", "products", "p1"));
});
test("rejects duplicate keys, invalid quantities and missing required fields", () => {
  const product = { type: "products", key: "p", data: { name: "T-shirt" } };
  assert.throws(() => prepareImport({ source: "s", records: [product, product] }), /Duplicate/);
  assert.throws(() => prepareImport({ source: "s", records: [{ type: "inventory", key: "i", data: { product_key: "p", available_quantity: -1 } }] }), /nonnegative/);
  assert.throws(() => prepareImport({ source: "s", records: [{ type: "products", key: "p", data: {} }] }), /required/);
});
test("existing records are never overwritten", async () => {
  const db = { from() { return { select() { return { eq() { return { async maybeSingle() { return { data: { id: "existing" } }; } }; } }; }, insert() { throw new Error("unexpected insert"); } }; } };
  const rows = prepareImport({ source: "s", records: [{ type: "products", key: "p", data: { name: "T-shirt" } }] });
  assert.deepEqual(await applyImport(db, rows), { results: [{ table: "products", key: "p", status: "exists" }], failed: null });
});
