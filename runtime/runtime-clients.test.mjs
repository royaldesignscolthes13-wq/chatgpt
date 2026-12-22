import test from "node:test";
import assert from "node:assert/strict";
import { createRuntimeClients } from "./runtime-clients.mjs";
test("runtime connects the chosen model to the text adapter", async () => {
  let sent, usage;
  const client = { chat: { completions: { async create(input) {
    sent = input;
    return { choices: [{ message: { content: "Report draft" }, finish_reason: "stop" }], usage: { total_tokens: 10 } };
  } } } };
  const runtime = createRuntimeClients({ db: {}, openRouterClient: client, onUsage: item => { usage = item; } });
  assert.equal(runtime.allowModelUsage, false);
  assert.equal((await runtime.ai.generate({ instructions: "Report", input: "Summarize" })).text, "Report draft");
  assert.equal(sent.model, "z-ai/glm-5.3:free");
  assert.equal(usage.usage.total_tokens, 10);
});
test("runtime requires both clients", () => assert.throws(() => createRuntimeClients({})));
