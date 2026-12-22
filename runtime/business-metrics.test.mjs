import test from "node:test";
import assert from "node:assert/strict";
import { summarizeBusiness, summarizeProducts } from "./business-metrics.mjs";

test("separates currencies and excludes unverified expenses", () => {
  const result = summarizeBusiness({ orders: [
    { currency: "INR", revenue_amount: "100.50", order_status: "pending" },
    { currency: "USD", revenue_amount: 5 },
    { currency: "INR", revenue_amount: null }
  ], expenses: [
    { currency: "INR", amount: "20.25", verified: true },
    { currency: "INR", amount: 90, verified: false }
  ] });
  assert.equal(result.order_count, 3);
  assert.equal(result.totals_by_currency.INR.recorded_order_amount, 100.5);
  assert.equal(result.totals_by_currency.INR.verified_expenses, 20.25);
  assert.equal(result.totals_by_currency.INR.orders_without_amount, 1);
  assert.equal(result.totals_by_currency.USD.recorded_order_amount, 5);
  assert.equal(result.unverified_expenses, 1);
  assert.equal("profit" in result, false);
});
test("missing currency and invalid amounts remain visible", () => {
  assert.equal(summarizeBusiness({ orders: [{ revenue_amount: 4 }] }).unknown_currency_orders, 1);
  assert.throws(() => summarizeBusiness({ orders: [{ currency: "INR", revenue_amount: -1 }] }), /Invalid/);
});

test("product rankings use mapped complete paid orders and recorded design names", () => {
  const products = [
    { id: "p1", name: "Tee", design_name: "Black", metadata: { rd_external_source: "store", rd_external_id: "x" } },
    { id: "p2", name: "Hoodie", metadata: { rd_external_source: "store", rd_external_id: "y" } }
  ];
  const payload = { rd_line_items_complete: true, rd_line_items: [
    { product_external_id: "x", quantity: 3 }, { product_external_id: "y", quantity: 1 },
    { product_external_id: "missing", quantity: 2 }
  ] };
  const result = summarizeProducts([
    { external_source: "store", payment_status: "paid", order_status: "unfulfilled", source_payload: payload },
    { external_source: "store", payment_status: "paid", order_status: "cancelled", source_payload: payload },
    { external_source: "store", payment_status: "paid", source_payload: {} }
  ], products);
  assert.equal(result.products[0].units, 3);
  assert.deepEqual(result.designs, [{ name: "Black", units: 3 }]);
  assert.equal(result.included_orders, 1);
  assert.equal(result.excluded_orders, 2);
  assert.equal(result.unmatched_lines, 1);
});
