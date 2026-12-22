import test from "node:test";
import assert from "node:assert/strict";
import { createLocalBusinessServer } from "./local-server.mjs";

test("local business host returns task records", async () => {
  const query = {
    select() { return this; }, order() { return this; },
    limit() { return Promise.resolve({ data: [{ id: "fixture", title: "Example task" }], error: null }); }
  };
  const server = createLocalBusinessServer({ db: { from() { return query; } } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/business/tasks");
    assert.equal(response.status, 200);
    assert.equal((await response.json()).records[0].id, "fixture");
  } finally { await new Promise(resolve => server.close(resolve)); }
});
