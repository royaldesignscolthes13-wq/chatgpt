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
    const result = await db.from(table).select(columns).gte(dateField, period.start).lt(dateField, period.end)
      .order("id", { ascending: true }).range(offset, offset + page - 1);
    if (result.error) throw new Error(result.error.message || "Business totals unavailable");
    const batch = result.data || [];
    rows.push(...batch);
    if (batch.length < page) return rows;
  }
  throw new Error("Business totals exceed the supported record limit");
}
export async function businessPeriodSummary(db, period) {
  if (!period?.start || !period?.end || period.start >= period.end) throw new Error("Valid period required");
  const orders = await readPeriod(db, "orders", "id,order_status,payment_status,currency,revenue_amount", "ordered_at", period);
  const expenses = await readPeriod(db, "expenses", "id,currency,amount,verified", "incurred_at", period);
  return { period, ...summarizeBusiness({ orders, expenses }) };
}
