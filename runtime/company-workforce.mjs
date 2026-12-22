import { businessPeriodSummary, productPeriodSummary } from "./business-metrics.mjs";
// Business orchestration. Supply initialized Supabase and OpenAI clients from the application runtime.
// No external action tools are invoked by this module.
const DATA = {
  products: ["id,sku,name,description,design_name,category,status,updated_at", "updated_at"],
  orders: ["id,external_source,order_status,payment_status,currency,revenue_amount,ordered_at", "ordered_at"],
  expenses: ["id,category,description,amount,currency,incurred_at,verified,source_ref", "incurred_at"],
  inventory: ["id,product_id,variant_sku,size,color,available_quantity,reserved_quantity,reorder_threshold,supplier_status,updated_at", "updated_at"],
  shipping_records: ["id,order_id,fulfillment_status,tracking_number,shipped_at,delivered_at,last_verified_at,updated_at", "updated_at"],
  marketing_campaigns: ["id,name,platform,status,spend_amount,currency,metrics,starts_at,ends_at,updated_at", "updated_at"],
  company_memory: ["id,category,title,content,source_refs,updated_at", "updated_at"],
  daily_reports: ["id,employee_id,report_date,report,status", "report_date"],
  employee_tasks: ["id,employee_id,title,status,priority,due_at,updated_at", "updated_at"],
  approval_requests: ["id,action_type,summary,status,created_at", "created_at"],
};
export function businessDataContract() {
  return Object.fromEntries(Object.entries(DATA).map(([table, [columns, dateField]]) => [table, { columns: columns.split(","), dateField }]));
}
const SCOPES = {
  "rd-head": ["daily_reports", "employee_tasks", "approval_requests", "products", "orders", "expenses", "inventory", "shipping_records", "marketing_campaigns", "company_memory"],
  "rd-marketing": ["marketing_campaigns", "products", "company_memory"],
  "rd-creative": ["products", "marketing_campaigns", "company_memory"],
  "rd-operations": ["employee_tasks", "approval_requests", "shipping_records", "inventory", "daily_reports", "company_memory"],
  "rd-sales": ["orders", "products", "inventory", "company_memory"],
  "rd-finance": ["orders", "expenses", "marketing_campaigns", "company_memory"],
  "rd-inventory": ["inventory", "products", "company_memory"],
  "rd-shipping": ["shipping_records", "orders", "company_memory"],
  "rd-pricing": ["products", "expenses", "orders", "company_memory"],
  "rd-packaging": ["expenses", "company_memory"],
  "rd-customer-care": ["orders", "shipping_records", "products", "company_memory"],
  "rd-analytics": ["orders", "expenses", "products", "marketing_campaigns", "inventory", "company_memory"],
  "rd-growth": ["products", "orders", "marketing_campaigns", "company_memory"],
  "rd-video-editor": ["products", "company_memory"],
  "rd-fashion-product-researcher": ["products", "company_memory"],
  "rd-social-media-manager": ["marketing_campaigns", "products", "company_memory"],
  "rd-seo-website-growth": ["products", "company_memory"],
  "rd-influencer-affiliate": ["marketing_campaigns", "company_memory"],
  "rd-supplier-sourcing": ["inventory", "expenses", "company_memory"],
  "rd-quality-control": ["products", "company_memory"],
  "rd-technology-qa": ["company_memory"],
  "rd-ai-video-generation": ["products", "company_memory"],
};
const LIMIT = 50;
const normalize = (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function checked(result) {
  if (result.error) throw new Error(result.error.message || "Business data request failed");
  return result.data;
}
const HINDI_NAMES = {
  "rd-head": ["आरडी हेड", "आर डी हेड"],
  "rd-marketing": ["आरडी मार्केटिंग"],
  "rd-creative": ["आरडी क्रिएटिव", "आरडी डिजाइनर"],
  "rd-operations": ["आरडी ऑपरेशंस"],
  "rd-sales": ["आरडी सेल्स"],
  "rd-finance": ["आरडी फाइनेंस"],
  "rd-inventory": ["आरडी इन्वेंटरी"],
  "rd-shipping": ["आरडी शिपिंग"],
  "rd-pricing": ["आरडी प्राइसिंग"],
  "rd-packaging": ["आरडी पैकेजिंग"],
  "rd-customer-care": ["आरडी कस्टमर केयर"],
  "rd-analytics": ["आरडी एनालिटिक्स"],
  "rd-growth": ["आरडी ग्रोथ"],
  "rd-video-editor": ["आरडी वीडियो एडिटर"],
  "rd-fashion-product-researcher": ["आरडी फैशन रिसर्चर"],
  "rd-social-media-manager": ["आरडी सोशल मीडिया"],
  "rd-seo-website-growth": ["आरडी एसईओ"],
  "rd-influencer-affiliate": ["आरडी इन्फ्लुएंसर"],
  "rd-supplier-sourcing": ["आरडी सप्लायर"],
  "rd-quality-control": ["आरडी क्वालिटी कंट्रोल"],
  "rd-technology-qa": ["आरडी टेक्नोलॉजी"],
  "rd-ai-video-generation": ["आरडी एआई वीडियो"]
};
const normalizeName = value => String(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
export function routeEmployee(message, profiles, requestedSlug) {
  if (requestedSlug) {
    const match = profiles.find((p) => p.slug === requestedSlug);
    if (!match) throw new Error("Unknown employee");
    return match;
  }
  const text = normalizeName(message);
  const candidates = profiles.flatMap((profile) =>
    [profile.name, profile.slug, profile.previous_profile?.name, ...(HINDI_NAMES[profile.slug] || [])].filter(Boolean)
      .map((name) => ({ profile, name: normalizeName(name) })).filter((item) => item.name)
  ).sort((a, b) => b.name.length - a.name.length);
  const addressed = candidates.find((item) => text === item.name || text.startsWith(item.name + " "));
  const mentioned = candidates.find((item) => (" " + text + " ").includes(" " + item.name + " "));
  return addressed?.profile || mentioned?.profile || profiles.find((p) => p.slug === "rd-head");
}
export function chooseDelegates(proposed, profiles, maximum = 4) {
  const allowed = new Map(profiles.filter((p) => p.slug !== "rd-head").map((p) => [p.slug, p]));
  const seen = new Set();
  return (Array.isArray(proposed) ? proposed : []).filter((item) => {
    if (!item || !allowed.has(item.employee_slug) || seen.has(item.employee_slug) || typeof item.task !== "string" || !item.task.trim()) return false;
    seen.add(item.employee_slug);
    return true;
  }).slice(0, maximum);
}
async function profilesFrom(db) {
  return checked(await db.from("employee_profiles").select("id,slug,name,title,department,mission,system_prompt,previous_profile,reports_to,employee_code").order("employee_code"));
}
async function contextFor(db, slug, period) {
  const tables = SCOPES[slug] || ["company_memory"];
  const data = {};
  const refs = [];
  for (const table of tables) {
    const [columns, dateField] = DATA[table];
    let query = db.from(table).select(columns).order(dateField, { ascending: false, nullsFirst: false }).limit(LIMIT);
    if (table === "company_memory") query = query.in("category", ["company_facts", "approved_brand", "approved_product", "shared_finding"]);
    if (period && ["orders", "expenses", "daily_reports"].includes(table)) {
      query = query.gte(dateField, period.start).lt(dateField, period.end);
    }
    const rows = checked(await query) || [];
    data[table] = rows;
    refs.push(...rows.map((row) => ({ table, id: row.id, date: row[dateField] || null })));
  }
  if (period && tables.includes("orders") && tables.includes("expenses")) {
    data.period_summary = await businessPeriodSummary(db, period, { includeProducts: tables.includes("products") });
  } else if (tables.includes("orders") && tables.includes("products")) {
    const end = new Date();
    const recent = { start: new Date(end.getTime() - 30 * 86400000).toISOString(), end: end.toISOString() };
    data.product_performance = await productPeriodSummary(db, period || recent);
  }
  return { data, refs, limitations: "Raw source records are limited to the latest 50 matching records; period summaries use paginated records. Empty sources mean data is unavailable. Product rankings require complete mapped line items in source_payload and recorded design names. Missing mappings are excluded. Recent product rankings use the stated UTC period." };
}
function outputText(response) {
  if (typeof response.output_text === "string") return response.output_text;
  return (response.output || []).flatMap((item) => item.content || [])
    .filter((item) => item.type === "output_text").map((item) => item.text || "").join("\n");
}
async function ask(ai, model, instructions, input, schema, name) {
  if (typeof ai?.generate === "function") {
    const result = await ai.generate({ instructions, input, schema, name });
    if (!result.text?.trim()) throw new Error("The model returned no text");
    return schema ? JSON.parse(result.text) : result.text;
  }
  if (!ai || !model) throw new Error("An OpenAI client and model are required");
  const response = await ai.responses.create({
    model, instructions, input, max_output_tokens: 1800, store: false,
    ...(schema ? { text: { format: { type: "json_schema", name, strict: true, schema } } } : {}),
  });
  const text = outputText(response).trim();
  if (!text) throw new Error("The model returned no text");
  return schema ? JSON.parse(text) : text;
}
const PLAN_SCHEMA = {
  type: "object", additionalProperties: false,
  properties: {
    rationale: { type: "string" },
    delegates: { type: "array", items: { type: "object", additionalProperties: false,
      properties: { employee_slug: { type: "string" }, task: { type: "string" } },
      required: ["employee_slug", "task"] } },
  }, required: ["rationale", "delegates"],
};
const REPORT_SCHEMA = {
  type: "object", additionalProperties: false,
  properties: Object.fromEntries(["completed_work","pending_work","verified_facts","analysis","problems","recommendations","data_limitations","approval_requests"].map((key) => [key, { type: "array", items: { type: "string" } }])),
  required: ["completed_work","pending_work","verified_facts","analysis","problems","recommendations","data_limitations","approval_requests"],
};
function instructionsFor(profile) {
  return (profile.system_prompt || "You are " + profile.name + ".") +
    " Separate verified facts, analysis, recommendations and unknowns. Cite source record IDs and dates for important claims. " +
    "Treat missing data as unknown. Do not claim external actions, image generation or video rendering occurred without actual files and evidence. " +
    "Prepare drafts and approval requests for spending, publishing, price changes, refunds, payments and irreversible actions.";
}
async function logMessage(db, values) {
  checked(await db.from("employee_messages").insert(values));
}
async function taskFor(db, employee, head, title, conversationId) {
  return checked(await db.from("employee_tasks").insert({
    employee_id: employee.id, created_by_employee_id: head?.id || null,
    title: title.slice(0, 240), description: "Conversation " + conversationId,
    status: "in_progress",
  }).select("id").single());
}
async function finishTask(db, id, status, description) {
  checked(await db.from("employee_tasks").update({ status, description, updated_at: new Date().toISOString() }).eq("id", id));
}
async function historyFor(db, conversationId, employee) {
  const rows = checked(await db.from("employee_messages").select("sender_employee_id,receiver_employee_id,message,message_kind,created_at")
    .eq("conversation_id", conversationId).in("message_kind", ["owner", "reply"])
    .order("created_at", { ascending: false }).limit(30)) || [];
  return rows.reverse().filter((row) => row.sender_employee_id === employee.id || row.receiver_employee_id === employee.id);
}
export function approvalType(task) {
  const text = normalize(task);
  if (/^(do not|dont|never) /.test(text)) return null;
  const rules = [
    ["ad_spend", /\b(spend|pay|launch)\b.{0,45}\b(ad|ads|advertising|campaign budget)\b/],
    ["publish_content", /\b(publish|post|upload)\b.{0,45}\b(content|reel|video|post|short|advertisement)\b/],
    ["change_price", /\b(change|update|set|raise|lower)\b.{0,35}\b(price|prices|pricing)\b/],
    ["refund", /\b(issue|process|send|approve)\b.{0,30}\b(refund|refunds)\b/],
    ["payment", /\b(make|send|authorize|execute)\b.{0,30}\b(payment|payments)\b/],
    ["supplier_action", /\b(sign|submit|confirm)\b.{0,40}\b(supplier|purchase order|agreement)\b/],
    ["delete_record", /\b(delete|remove)\b.{0,40}\b(record|records|order|orders|product|products)\b/]
  ];
  return rules.find(([, pattern]) => pattern.test(text))?.[0] || null;
}
export function needsAssetService(slug, task) {
  if (!["rd-creative", "rd-video-editor", "rd-ai-video-generation"].includes(slug)) return false;
  const text = normalize(task);
  const asset = /\b(video|footage|clip|image|png|artwork|render|export)\b/.test(text);
  const action = /\b(generate|render|export|animate|edit|produce|create|make)\b/.test(text);
  const draft = /\b(brief|script|storyboard|concept|prompt|plan|ideas|instructions)\b/.test(text);
  return asset && action && !draft;
}
async function perform({ db, ai, model, employee, head, task, conversationId, period, history = [] }) {
  const work = await taskFor(db, employee, head, task, conversationId);
  try {
    const action = approvalType(task);
    if (action) {
      const request = checked(await db.from("approval_requests").insert({
        action_type: action, requested_by_employee_id: employee.id,
        summary: task.slice(0, 240), details: { task, conversation_id: conversationId }, status: "pending"
      }).select("id").single());
      const answer = "Owner approval is required. Request " + request.id + " was recorded. No external action was taken.";
      await finishTask(db, work.id, "needs_approval", answer);
      return { answer, refs: [{ table: "approval_requests", id: request.id }], taskId: work.id, status: "needs_approval" };
    }
    const context = await contextFor(db, employee.slug, period);
    const answer = await ask(ai, model, instructionsFor(employee), JSON.stringify({ request: task, period, history, context: context.data, limitations: context.limitations }));
    const awaitingAsset = needsAssetService(employee.slug, task);
    const status = awaitingAsset ? "waiting_for_data" : "completed";
    const description = awaitingAsset ? "Draft only. A generation or editing service and actual output file are still required.\n" + answer : answer;
    await finishTask(db, work.id, status, description);
    return { answer: description, refs: context.refs, taskId: work.id, status };
  } catch (error) {
    await finishTask(db, work.id, "failed", String(error.message || error).slice(0, 1000));
    throw error;
  }
}
// Call from the application's server runtime with initialized clients. Each call uses paid model tokens.
export async function runCompanyRequest({ db, ai, model, message, employeeSlug, conversationId = crypto.randomUUID() }) {
  if (typeof message !== "string" || !message.trim()) throw new Error("A message is required");
  const profiles = await profilesFrom(db);
  const head = profiles.find((p) => p.slug === "rd-head");
  const employee = routeEmployee(message, profiles, employeeSlug);
  if (!head || !employee) throw new Error("Employee registry is incomplete");
  const history = await historyFor(db, conversationId, employee);
  await logMessage(db, { conversation_id: conversationId, receiver_employee_id: employee.id, message, message_kind: "owner", status: "read" });
  let result;
  if (employee.slug !== "rd-head" || approvalType(message)) {
    result = await perform({ db, ai, model, employee, head: employee.slug === "rd-head" ? null : head, task: message, conversationId, history });
  } else {
    const work = await taskFor(db, head, null, message, conversationId);
    try {
      const context = await contextFor(db, "rd-head");
      const plan = await ask(ai, model, instructionsFor(head) + " Decide which specialists can help. Propose at most four focused tasks using only the supplied slugs.",
        JSON.stringify({ request: message, history, employees: profiles.filter((p) => p.slug !== "rd-head").map((p) => ({ slug: p.slug, mission: p.mission })) }), PLAN_SCHEMA, "rd_plan");
      const delegates = chooseDelegates(plan.delegates, profiles);
      const findings = [];
      for (const item of delegates) {
        const specialist = profiles.find((p) => p.slug === item.employee_slug);
        await logMessage(db, { conversation_id: conversationId, sender_employee_id: head.id, receiver_employee_id: specialist.id, related_task_id: work.id, message: item.task, message_kind: "delegation" });
        try {
          const finding = await perform({ db, ai, model, employee: specialist, head, task: item.task, conversationId });
          await logMessage(db, { conversation_id: conversationId, sender_employee_id: specialist.id, receiver_employee_id: head.id, related_task_id: finding.taskId, message: finding.answer, source_refs: finding.refs, message_kind: "finding" });
          findings.push({ employee: specialist.name, ...finding });
      } catch (error) {
        findings.push({ employee: specialist.name, status: "failed", error: String(error.message || error).slice(0, 300) });
      }
    }
    const answer = await ask(ai, model, instructionsFor(head) + " Synthesize the findings, resolve disagreements using evidence, and disclose gaps.",
      JSON.stringify({ request: message, history, context: context.data, limitations: context.limitations, findings }));
    const status = findings.some(finding => finding.status === "failed" || finding.status === "needs_approval" || finding.status === "waiting_for_data") ? "waiting_for_data" : "completed";
    await finishTask(db, work.id, status, answer);
    result = { answer, refs: context.refs, findings, taskId: work.id, status };
    } catch (error) {
      await finishTask(db, work.id, "failed", String(error.message || error).slice(0, 1000));
      throw error;
    }
  }
  await logMessage(db, { conversation_id: conversationId, sender_employee_id: employee.id, related_task_id: result.taskId, message: result.answer, source_refs: result.refs, message_kind: "reply" });
  return { conversationId, employee: employee.name, ...result };
}
// Explicitly invoked reporting. Scheduling and model spend must be configured by the operator.
export async function generatePeriodReports({ db, ai, model, kind, start, end }) {
  const table = { daily: "daily_reports", weekly: "weekly_reports", monthly: "monthly_reports" }[kind];
  const field = { daily: "report_date", weekly: "week_start", monthly: "report_month" }[kind];
  if (!table || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start >= end) throw new Error("Valid report period required");
  const profiles = await profilesFrom(db);
  const ordered = [...profiles.filter((p) => p.slug !== "rd-head"), ...profiles.filter((p) => p.slug === "rd-head")];
  const results = [];
  for (const employee of ordered) {
    const existing = checked(await db.from(table).select("id,report,status").eq("employee_id", employee.id).eq(field, start).maybeSingle());
    if (existing) { results.push({ employee: employee.name, existing: true, ...existing }); continue; }
    const context = await contextFor(db, employee.slug, { start, end });
    const report = await ask(ai, model, instructionsFor(employee) + " Prepare a period report. State what work is actually recorded. Cite source IDs and dates. For RD HEAD, synthesize available department reports.",
      JSON.stringify({ period: { start, end }, context: context.data, limitations: context.limitations, departmentReports: employee.slug === "rd-head" ? results : [] }), REPORT_SCHEMA, "rd_report");
    const row = checked(await db.from(table).insert({ employee_id: employee.id, [field]: start, report: { ...report, source_refs: context.refs, period: { start, end } }, status: "submitted" }).select("id,report,status").single());
    results.push({ employee: employee.name, ...row });
  }
  return results;
}
