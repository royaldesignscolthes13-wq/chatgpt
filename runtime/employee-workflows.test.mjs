import test from "node:test";
import assert from "node:assert/strict";
import { runCompanyRequest, generatePeriodReports } from "./company-workforce.mjs";

// Synthetic registry matching the current employee slugs. No external services are called.
const slugs = [
  "rd-marketing",
  "rd-creative",
  "rd-operations",
  "rd-sales",
  "rd-finance",
  "rd-inventory",
  "rd-shipping",
  "rd-pricing",
  "rd-packaging",
  "rd-customer-care",
  "rd-analytics",
  "rd-growth",
  "rd-video-editor",
  "rd-fashion-product-researcher",
  "rd-social-media-manager",
  "rd-seo-website-growth",
  "rd-influencer-affiliate",
  "rd-supplier-sourcing",
  "rd-quality-control",
  "rd-technology-qa",
  "rd-ai-video-generation"
];
function fixture() {
  const profiles = ["rd-head", ...slugs].map(slug => ({
    id: slug, slug, name: slug.toUpperCase(), system_prompt: "Department instructions for " + slug, mission: slug
  }));
  const tables = { employee_profiles: profiles, employee_tasks: [], employee_messages: [],
    daily_reports: [], weekly_reports: [], monthly_reports: [], approval_requests: [],
    products: [], orders: [], expenses: [], inventory: [], shipping_records: [], marketing_campaigns: [], company_memory: [] };
  class Query {
    constructor(table) { this.table = table; this.filters = []; }
    select() { return this; }
    order() { return this; }
    eq(k,v) { this.filters.push(r => r[k] === v); return this; }
    in(k,v) { this.filters.push(r => v.includes(r[k])); return this; }
    gte(k,v) { this.filters.push(r => r[k] >= v); return this; }
    lt(k,v) { this.filters.push(r => r[k] < v); return this; }
    limit(n) { this.max = n; return this; }
    range(a,b) { this.page = [a,b]; return this; }
    single() { this.one = true; return this; }
    maybeSingle() { this.one = true; return this; }
    insert(value) { this.inserted = value; return this; }
    update(value) { this.updated = value; return this; }
    then(resolve, reject) {
      try {
        const table = tables[this.table];
        if (!table) throw new Error("Unknown table " + this.table);
        let rows;
        if (this.inserted) {
          const row = { id: crypto.randomUUID(), ...this.inserted };
          table.push(row); rows = [row];
        } else {
          rows = table.filter(row => this.filters.every(fn => fn(row)));
          if (this.updated) rows.forEach(row => Object.assign(row, this.updated));
          if (this.max) rows = rows.slice(0, this.max);
          if (this.page) rows = rows.slice(this.page[0], this.page[1] + 1);
        }
        resolve({ data: this.one ? rows[0] || null : rows, error: null });
      } catch (error) { reject(error); }
    }
  }
  const calls = [];
  const ai = { async generate(request) {
    calls.push(request);
    if (request.name === "rd_plan") return { text: JSON.stringify({ rationale: "Review selected departments",
      delegates: [{ employee_slug: "rd-sales", task: "Review recorded orders" },
        { employee_slug: "rd-finance", task: "Review recorded expenses" }] }) };
    if (request.name === "rd_report") return { text: JSON.stringify({ completed_work: [], pending_work: [],
      verified_facts: [], analysis: [], problems: [], recommendations: [], data_limitations: ["No records"], approval_requests: [] }) };
    return { text: "Fixture business response" };
  } };
  return { db: { from: table => new Query(table) }, ai, tables, calls };
}
test("every specialist can receive a request and record a response", async () => {
  const f = fixture();
  for (const slug of slugs) {
    const result = await runCompanyRequest({ ...f, employeeSlug: slug, message: "Prepare a department summary" });
    assert.equal(result.status, "completed", slug);
    assert.equal(f.tables.employee_tasks.at(-1).employee_id, slug);
    assert.ok(f.calls.at(-1).instructions.includes("Department instructions for " + slug));
  }
  assert.equal(f.tables.employee_tasks.length, 21);
  assert.equal(f.tables.employee_messages.length, 42);
});
test("RD HEAD collects selected department results", async () => {
  const f = fixture();
  const result = await runCompanyRequest({ ...f, message: "RD HEAD, summarize the company" });
  assert.deepEqual(result.findings.map(x => x.employee), ["RD-SALES", "RD-FINANCE"]);
  assert.equal(f.tables.employee_tasks.length, 3);
  assert.equal(f.tables.employee_messages.filter(x => x.message_kind === "finding").length, 2);
});
test("period reporting includes all specialists and the head", async () => {
  const f = fixture();
  const reports = await generatePeriodReports({ ...f, kind: "daily", start: "2026-12-20", end: "2026-12-21" });
  assert.equal(reports.length, 22);
  assert.equal(reports.at(-1).employee, "RD-HEAD");
  const headInput = JSON.parse(f.calls.at(-1).input);
  assert.equal(headInput.departmentReports.length, 21);
  assert.equal(f.tables.daily_reports.length, 22);
});

test("a failed specialist leaves the head task waiting for follow-up", async () => {
  const f = fixture();
  const original = f.ai.generate;
  f.ai.generate = async request => {
    if (request.instructions.includes("Department instructions for rd-sales")) throw new Error("Fixture failure");
    return original(request);
  };
  const result = await runCompanyRequest({ ...f, message: "RD HEAD, summarize the company" });
  assert.equal(result.status, "waiting_for_data");
  assert.equal(f.tables.employee_tasks.find(task => task.employee_id === "rd-head").status, "waiting_for_data");
  assert.equal(result.findings[0].status, "failed");
});
