import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { businessDataContract } from "./company-workforce.mjs";

const schema = JSON.parse(await readFile(new URL("./fixtures/business-columns.json", import.meta.url), "utf8"));

test("business queries match the recorded database columns", () => {
  for (const [table, { columns, dateField }] of Object.entries(businessDataContract())) {
    assert.ok(schema[table], `Missing table in schema snapshot: ${table}`);
    for (const column of new Set([...columns, dateField])) {
      assert.ok(schema[table].includes(column), `Unknown column: ${table}.${column}`);
    }
    assert.ok(columns.includes(dateField), `Date field must be selected: ${table}.${dateField}`);
  }
});
