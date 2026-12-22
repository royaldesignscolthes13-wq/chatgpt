// Recorded totals are not profit. No unverified expenses or mixed currencies are combined.
function amount(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error("Invalid recorded amount");
  return n;
}
function currency(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}
export function summarizeBusiness({ orders = [], expenses = [] }) {
  const totals = {};
  const bucket = (code) => totals[code] ??= { order_count: 0, recorded_order_amount: 0, orders_without_amount: 0, verified_expenses: 0 };
  const orderStatuses = {};
  const paymentStatuses = {};
  let unknownCurrencyOrders = 0, unverifiedExpenses = 0, unknownCurrencyExpenses = 0;
  for (const order of orders) {
    const status = order.order_status || "unknown", payment = order.payment_status || "unknown";
    orderStatuses[status] = (orderStatuses[status] || 0) + 1;
    paymentStatuses[payment] = (paymentStatuses[payment] || 0) + 1;
    const code = currency(order.currency);
    if (!code) { unknownCurrencyOrders++; continue; }
    const b = bucket(code), n = amount(order.revenue_amount);
    b.order_count++;
    if (n === null) b.orders_without_amount++;
    else b.recorded_order_amount += n;
  }
  for (const expense of expenses) {
    if (expense.verified !== true) { unverifiedExpenses++; continue; }
    const code = currency(expense.currency), n = amount(expense.amount);
    if (!code) { unknownCurrencyExpenses++; continue; }
    if (n !== null) bucket(code).verified_expenses += n;
  }
  for (const b of Object.values(totals)) {
    b.recorded_order_amount = Number(b.recorded_order_amount.toFixed(4));
    b.verified_expenses = Number(b.verified_expenses.toFixed(4));
  }
  return { order_count: orders.length, order_statuses: orderStatuses, payment_statuses: paymentStatuses,
    totals_by_currency: totals, unknown_currency_orders: unknownCurrencyOrders,
    unverified_expenses: unverifiedExpenses, unknown_currency_expenses: unknownCurrencyExpenses,
    limitations: ["Recorded order amounts include all order statuses and are not verified receipts.", "Expenses may be incomplete. Profit cannot be calculated from these totals."] };
}
async function readPeriod(db, table, columns, dateField, period) {
  const rows = [], page = 500;
  for (let offset = 0; offset < 100000; offset += page) {
    let query = db.from(table).select(columns);
    if (period) query = query.gte(dateField, period.start).lt(dateField, period.end);
    const result = await query.order("id", { ascending: true }).range(offset, offset + page - 1);
    if (result.error) throw new Error(result.error.message || "Business totals unavailable");
    const batch = result.data || [];
    rows.push(...batch);
    if (batch.length < page) return rows;
  }
  throw new Error("Business totals exceed the supported record limit");
}
// Only complete line-item records from paid, non-cancelled orders are ranked.
export function summarizeProducts(orders, products) {
  const lookup = new Map();
  for (const product of products) {
    const meta = product.metadata || {};
    if (meta.rd_external_source && meta.rd_external_id)
      {
        const key = JSON.stringify([meta.rd_external_source, meta.rd_external_id]);
        lookup.set(key, lookup.has(key) ? null : product);
      }
  }
  const counts = new Map(), designs = new Map();
  let includedOrders = 0, excludedOrders = 0, unmatchedLines = 0;
  for (const order of orders) {
    const payload = order.source_payload || {};
    if (String(order.payment_status).toLowerCase() !== "paid" ||
        ["cancelled", "canceled"].includes(String(order.order_status).toLowerCase()) ||
        payload.rd_line_items_complete !== true || !Array.isArray(payload.rd_line_items)) {
      excludedOrders++; continue;
    }
    includedOrders++;
    for (const line of payload.rd_line_items) {
      if (!line || typeof line !== "object") { unmatchedLines++; continue; }
      const product = lookup.get(JSON.stringify([order.external_source, line.product_external_id]));
      if (!product || !Number.isSafeInteger(line.quantity) || line.quantity < 0) { unmatchedLines++; continue; }
      const row = counts.get(product.id) || { product_id: product.id, name: product.name, design_name: product.design_name || null, units: 0 };
      row.units += line.quantity; counts.set(product.id, row);
      if (product.design_name) designs.set(product.design_name, (designs.get(product.design_name) || 0) + line.quantity);
    }
  }
  const rankedProducts = [...counts.values()].sort((a,b) => b.units - a.units || a.name.localeCompare(b.name));
  const rankedDesigns = [...designs].map(([name,units]) => ({ name, units })).sort((a,b) => b.units - a.units || a.name.localeCompare(b.name));
  return { products: rankedProducts.slice(0, 50), designs: rankedDesigns.slice(0, 50),
    product_count: rankedProducts.length, design_count: rankedDesigns.length,
    included_orders: includedOrders, excluded_orders: excludedOrders, unmatched_lines: unmatchedLines,
    basis: "Current recorded units in paid, non-cancelled orders with complete line items. Missing product mappings are excluded. Design names must be recorded." };
}
export async function productPeriodSummary(db, period) {
  if (!period?.start || !period?.end || period.start >= period.end) throw new Error("Valid period required");
  const orders = await readPeriod(db, "orders", "id,order_status,payment_status,external_source,source_payload", "ordered_at", period);
  const products = orders.some(order => order.source_payload?.rd_line_items_complete === true)
    ? await readPeriod(db, "products", "id,name,design_name,metadata", null, null) : [];
  return { period, ...summarizeProducts(orders, products) };
}
export async function businessPeriodSummary(db, period, { includeProducts = false } = {}) {
  if (!period?.start || !period?.end || period.start >= period.end) throw new Error("Valid period required");
  const orders = await readPeriod(db, "orders", "id,order_status,payment_status,currency,revenue_amount,external_source,source_payload", "ordered_at", period);
  const expenses = await readPeriod(db, "expenses", "id,currency,amount,verified", "incurred_at", period);
  const result = { period, ...summarizeBusiness({ orders, expenses }) };
  if (includeProducts) {
    const products = orders.some(order => order.source_payload?.rd_line_items_complete === true)
      ? await readPeriod(db, "products", "id,name,design_name,metadata", null, null) : [];
    result.product_performance = summarizeProducts(orders, products);
  }
  return result;
}
