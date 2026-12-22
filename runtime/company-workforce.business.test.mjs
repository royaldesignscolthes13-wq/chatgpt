import test from "node:test";
import assert from "node:assert/strict";
import { runCompanyRequest, generatePeriodReports } from "./company-workforce.mjs";

function fixture() {
  const tables = {
    employee_profiles: [
      { id: "head", slug: "rd-head", name: "RD HEAD", system_prompt: "Coordinate." },
      { id: "marketing", slug: "rd-marketing", name: "RD MARKETING MANAGER", previous_profile: { name: "RD Marketing" }, system_prompt: "Analyze campaigns." },
      { id: "sales", slug: "rd-sales", name: "RD SALES MANAGER", previous_profile: { name: "RD Sales" }, system_prompt: "Analyze orders." },
      { id: "video", slug: "rd-ai-video-generation", name: "RD AI VIDEO GENERATION SPECIALIST", system_prompt: "Prepare video work." }
    ],
    products: [{ id: "p1", name: "Black tee", updated_at: "2026-12-20" }],
    orders: [{ id: "o1", revenue_amount: 1000, ordered_at: "2026-12-20" }],
    employee_tasks: [], employee_messages: [], approval_requests: [], daily_reports: [],
    weekly_reports: [], monthly_reports: [], expenses: [], inventory: [], shipping_records: [],
    marketing_campaigns: [], company_memory: []
  };
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.op = "select"; }
    select() { return this; }
    eq(key, value) { this.filters.push((row) => row[key] === value); return this; }
    in(key, values) { this.filters.push((row) => values.includes(row[key])); return this; }
    gte(key, value) { this.filters.push((row) => row[key] >= value); return this; }
    lt(key, value) { this.filters.push((row) => row[key] < value); return this; }
    order() { return this; }
    limit(value) { this.max = value; return this; }
    range(start, end) { this.page = [start, end]; return this; }
    insert(value) { this.op = "insert"; this.value = value; return this; }
    update(value) { this.op = "update"; this.value = value; return this; }
    single() { this.one = true; return this; }
    maybeSingle() { this.one = true; return this; }
    then(resolve, reject) {
      try {
        const table = tables[this.table] ||= [];
        let rows;
        if (this.op === "insert") {
          const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...this.value };
          table.push(row); rows = [row];
        } else {
          rows = table.filter((row) => this.filters.every((filter) => filter(row)));
          if (this.op === "update") rows.forEach((row) => Object.assign(row, this.value));
          if (this.max) rows = rows.slice(0, this.max);
          if (this.page) rows = rows.slice(this.page[0], this.page[1] + 1);
        }
        resolve({ data: this.one ? rows[0] || null : rows, error: null });
      } catch (error) { reject(error); }
    }
  }
  const calls = [];
  const ai = { responses: { create: async (request) => {
    calls.push(request);
    if (request.text?.format?.name === "rd_plan") return { output_text: JSON.stringify({ rationale: "Review sales", delegates: [{ employee_slug: "rd-sales", task: "Review orders" }] }) };
    if (request.text?.format?.name === "rd_report") return { output_text: JSON.stringify({
      completed_work: [], pending_work: [], verified_facts: [], analysis: [], problems: [],
      recommendations: [], data_limitations: ["Fixture data"], approval_requests: []
    }) };
    return { output_text: "Fixture response based on available records." };
  } } };
  return { tables, calls, db: { from: (table) => new Query(table) }, ai, model: "fixture" };
}

test("direct employee requests persist a task and conversation", async () => {
  const f = fixture();
  const result = await runCompanyRequest({ ...f, message: "RD Marketing, give me a report" });
  assert.equal(result.employee, "RD MARKETING MANAGER");
  assert.equal(f.tables.employee_tasks[0].status, "completed");
  assert.deepEqual(f.tables.employee_messages.map((m) => m.message_kind), ["owner", "reply"]);
  assert.ok(result.refs.some((ref) => ref.id === "p1"));
});

test("RD HEAD delegates and records the specialist finding", async () => {
  const f = fixture();
  const result = await runCompanyRequest({ ...f, message: "RD HEAD, review sales" });
  assert.equal(result.findings[0].employee, "RD SALES MANAGER");
  assert.ok(f.tables.employee_messages.some((m) => m.message_kind === "delegation"));
  assert.ok(f.tables.employee_messages.some((m) => m.message_kind === "finding"));
  assert.ok(f.tables.employee_tasks.some(task => task.employee_id === "sales"));
});

test("a price change creates a pending approval without a model call", async () => {
  const f = fixture();
  const result = await runCompanyRequest({ ...f, message: "RD HEAD, change the product price" });
  assert.equal(result.status, "needs_approval");
  assert.equal(f.tables.approval_requests[0].status, "pending");
  assert.equal(f.calls.length, 0);
});

test("video requests remain waiting until a real asset service exists", async () => {
  const f = fixture();
  const result = await runCompanyRequest({ ...f, employeeSlug: "rd-ai-video-generation", message: "Generate a video" });
  assert.equal(result.status, "waiting_for_data");
  assert.equal(f.tables.employee_tasks[0].status, "waiting_for_data");
});

test("period reports include the head after specialist reports and do not overwrite", async () => {
  const f = fixture();
  const args = { ...f, kind: "daily", start: "2026-12-20", end: "2026-12-21" };
  const first = await generatePeriodReports(args);
  assert.equal(first.at(-1).employee, "RD HEAD");
  assert.equal(f.tables.daily_reports.length, 4);
  const calls = f.calls.length;
  const second = await generatePeriodReports(args);
  assert.ok(second.every((row) => row.existing));
  assert.equal(f.calls.length, calls);
});
