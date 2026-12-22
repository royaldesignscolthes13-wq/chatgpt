import { createHash } from "node:crypto";

const TABLES = {
  products: { required: ["name"], fields: ["sku","name","description","design_name","category","status","metadata"] },
  orders: { required: ["ordered_at"], fields: ["external_source","external_order_id","order_status","payment_status","currency","revenue_amount","ordered_at","customer_ref","source_payload"] },
  expenses: { required: ["category","description","amount","incurred_at"], fields: ["category","description","amount","currency","incurred_at","source_ref","verified"] },
  inventory: { required: ["product_key","available_quantity"], fields: ["product_key","variant_sku","size","color","available_quantity","reserved_quantity","reorder_threshold","supplier_status","source_ref"] },
  shipping_records: { required: ["order_key","fulfillment_status"], fields: ["order_key","provider","fulfillment_status","tracking_number","shipped_at","delivered_at","last_verified_at"] },
  marketing_campaigns: { required: ["name"], fields: ["name","platform","status","spend_amount","currency","metrics","source_refs","starts_at","ends_at"] }
};
const numbers = new Set(["amount","revenue_amount","spend_amount"]);
const quantities = new Set(["available_quantity","reserved_quantity","reorder_threshold"]);
const dates = new Set(["incurred_at","ordered_at","shipped_at","delivered_at","last_verified_at","starts_at","ends_at"]);
const enums = { products: { status: ["draft","active","paused","discontinued"] }, marketing_campaigns: { status: ["draft","running","completed","paused"] } };

export function importId(source, table, key) {
  const bytes = createHash("sha256").update(JSON.stringify(["rd-cloth-import-v1",source,table,key])).digest().subarray(0,16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
function text(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " must be nonempty text");
  return value.trim();
}
export function prepareImport(document) {
  const source = text(document?.source, "source");
  if (!Array.isArray(document.records) || !document.records.length) throw new Error("records must be a nonempty array");
  const seen = new Set();
  const rows = document.records.map((entry, index) => {
    const table = entry?.type;
    if (!Object.hasOwn(TABLES, table)) throw new Error("Unsupported record type at row " + index);
    const key = text(entry.key, "key");
    const id = importId(source, table, key);
    if (seen.has(id)) throw new Error("Duplicate key in " + table + ": " + key);
    seen.add(id);
    const data = entry.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("data must be an object");
    for (const field of TABLES[table].required) {
      if (data[field] == null || data[field] === "") throw new Error(table + "." + field + " is required");
    }
    const row = { id };
    for (const [field, value] of Object.entries(data)) {
      if (!TABLES[table].fields.includes(field)) throw new Error("Unknown field " + table + "." + field);
      if (value === null) { row[field] = null; continue; }
      if (numbers.has(field)) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error(field + " must be a nonnegative number");
      } else if (quantities.has(field)) {
        if (!Number.isSafeInteger(value) || value < 0) throw new Error(field + " must be a nonnegative integer");
      } else if (dates.has(field)) {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error(field + " must be an ISO date");
        if (field === "incurred_at" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("incurred_at must be a date");
      } else if (field === "verified") {
        if (typeof value !== "boolean") throw new Error("verified must be boolean");
      } else if (["metrics","source_refs","metadata","source_payload"].includes(field)) {
        if (typeof value !== "object" || (field === "source_refs" && !Array.isArray(value)) || (field !== "source_refs" && Array.isArray(value))) throw new Error("Invalid " + field);
      } else {
        text(value, field);
      }
      const choices = enums[table]?.[field];
      if (choices && !choices.includes(value)) throw new Error("Invalid " + table + "." + field);
      if (field === "product_key" || field === "order_key") {
        const target = field === "product_key" ? "products" : "orders";
        row[field === "product_key" ? "product_id" : "order_id"] = importId(source, target, text(value, field));
      } else row[field] = value;
    }
    if (table === "orders") { row.external_source ??= source; row.external_order_id ??= key; }
    return { table, key, row };
  });
  const order = Object.keys(TABLES);
  return rows.sort((a,b) => order.indexOf(a.table) - order.indexOf(b.table));
}
// Inserts only. Existing records are never updated. Failures may leave earlier inserts in place.
export async function applyImport(db, prepared) {
  const results = [];
  for (const { table, key, row } of prepared) {
    const existing = await db.from(table).select("id").eq("id", row.id).maybeSingle();
    if (existing.error) throw new Error(table + ": " + existing.error.message);
    if (existing.data) { results.push({ table, key, status: "exists" }); continue; }
    const result = await db.from(table).insert(row).select("id").single();
    if (result.error) return { results, failed: { table, key, error: result.error.message } };
    results.push({ table, key, status: "inserted", id: result.data.id });
  }
  return { results, failed: null };
}
