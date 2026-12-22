import test from "node:test";
import assert from "node:assert/strict";
import { shopifyExport, metaInsightsExport } from "./provider-exports.mjs";
import { prepareImport } from "./business-import.mjs";

test("Shopify exports map product and order facts", () => {
  const doc = shopifyExport({ source: "store", pages: [{ data: {
    products: { edges: [{ node: { id: "gid://shopify/Product/1", title: "Tee", status: "ACTIVE" } }] },
    orders: { edges: [{ node: { id: "gid://shopify/Order/2", createdAt: "2026-12-01T00:00:00Z",
      displayFinancialStatus: "PAID", displayFulfillmentStatus: "UNFULFILLED",
      currentTotalPriceSet: { shopMoney: { amount: "499.00", currencyCode: "INR" } } } }] }
  } }] });
  assert.equal(doc.records[1].data.revenue_amount, 499);
  assert.equal(prepareImport(doc).length, 2);
});
test("Meta insights retain period and do not infer conversion or campaign status", () => {
  const doc = metaInsightsExport({ source: "meta-account", currency: "INR", rows: [
    { campaign_id: "1", campaign_name: "Launch", date_start: "2026-12-01", date_stop: "2026-12-02", spend: "10", clicks: "3" }
  ] });
  assert.equal(doc.records[0].data.spend_amount, 10);
  assert.equal(doc.records[0].data.status, undefined);
  assert.equal(prepareImport(doc).length, 1);
});
test("provider errors and duplicate periods are rejected", () => {
  assert.throws(() => shopifyExport({ source: "s", pages: [{ errors: ["error"] }] }), /errors/);
  const row = { campaign_id: "1", campaign_name: "C", date_start: "2026-12-01", date_stop: "2026-12-02", spend: "1" };
  assert.throws(() => metaInsightsExport({ source: "s", currency: "INR", rows: [row, row] }), /Duplicate/);
});

test("Shopify line item coverage is preserved for product rankings", () => {
  const doc = shopifyExport({ source: "store", pages: [{ data: {
    products: { edges: [{ node: { id: "p", title: "Tee", status: "ACTIVE" } }] },
    orders: { edges: [{ node: { id: "o", createdAt: "2026-12-01T00:00:00Z", displayFinancialStatus: "PAID",
      currentTotalPriceSet: { shopMoney: { amount: "100", currencyCode: "INR" } },
      lineItems: { pageInfo: { hasNextPage: false }, edges: [{ node: { product: { id: "p" }, currentQuantity: 2 } }] } } }] }
  } }] });
  assert.equal(doc.records[0].data.metadata.rd_external_id, "p");
  assert.equal(doc.records[1].data.source_payload.rd_line_items_complete, true);
  assert.equal(prepareImport(doc).length, 2);
});
