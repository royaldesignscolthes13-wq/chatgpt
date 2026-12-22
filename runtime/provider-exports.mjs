// Convert provider exports to the business import format. No network calls are made.
function requireString(value, field) {
  if (typeof value !== "string" || !value.trim()) throw new Error(field + " is required");
  return value.trim();
}
function money(value, field) {
  const number = Number(value);
  if (value == null || value === "" || !Number.isFinite(number) || number < 0) throw new Error("Invalid " + field);
  return number;
}
export function shopifyExport({ source, pages }) {
  requireString(source, "source");
  if (!Array.isArray(pages) || !pages.length) throw new Error("Shopify pages are required");
  const records = [], seen = new Set(), lastPage = {};
  for (const page of pages) {
    if (page.errors?.length) throw new Error("Shopify export contains GraphQL errors");
    const data = page.data || {};
    for (const type of ["products", "orders"]) {
      if (!data[type]) continue;
      const connection = data[type];
      lastPage[type] = connection.pageInfo?.hasNextPage;
      if (!Array.isArray(connection.edges)) throw new Error("Expected " + type + ".edges");
      for (const { node } of connection.edges) {
        const key = requireString(node?.id, type + " id");
        const unique = type + ":" + key;
        if (seen.has(unique)) throw new Error("Duplicate Shopify record " + key);
        seen.add(unique);
        if (type === "products") {
          const status = { ACTIVE: "active", DRAFT: "draft", ARCHIVED: "discontinued" }[node.status];
          if (!status) throw new Error("Unknown Shopify product status");
          records.push({ type, key, data: { name: requireString(node.title, "title"),
            ...(node.description?.trim() ? { description: node.description } : {}), category: node.productType || null, status,
            metadata: { rd_external_id: key, rd_external_source: source } } });
        } else {
          const total = node.currentTotalPriceSet?.shopMoney;
          const items = node.lineItems;
          const lines = Array.isArray(items?.edges) ? items.edges.map(({ node: line }) => ({
            product_external_id: line?.product?.id || null, quantity: line?.currentQuantity
          })) : null;
          records.push({ type, key, data: { external_source: source, external_order_id: key,
            ordered_at: requireString(node.createdAt, "createdAt"),
            order_status: node.cancelledAt ? "cancelled" : (node.displayFulfillmentStatus || "unknown").toLowerCase(),
            payment_status: (node.displayFinancialStatus || "unknown").toLowerCase(),
            currency: requireString(total?.currencyCode, "currencyCode"), revenue_amount: money(total?.amount, "amount"),
            ...(lines ? { source_payload: { rd_line_items: lines, rd_line_items_complete: items.pageInfo?.hasNextPage === false } } : {}) } });
        }
      }
    }
  }
  if (Object.values(lastPage).some(value => value === true)) throw new Error("Shopify export is incomplete; include the remaining pages");
  if (!records.length) throw new Error("No Shopify records found");
  return { source, records };
}
export function metaInsightsExport({ source, rows, currency }) {
  requireString(source, "source");
  if (!Array.isArray(rows) || !rows.length) throw new Error("Meta insight rows are required");
  const code = requireString(currency, "currency").toUpperCase();
  const seen = new Set();
  const records = rows.map(row => {
    const campaign = requireString(row.campaign_id, "campaign_id");
    const start = requireString(row.date_start, "date_start"), stop = requireString(row.date_stop, "date_stop");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(stop) || start > stop)
      throw new Error("Invalid Meta insight date range");
    const key = [campaign, start, stop].join(":");
    if (seen.has(key)) throw new Error("Duplicate Meta insight period");
    seen.add(key);
    return { type: "marketing_campaigns", key, data: {
      name: requireString(row.campaign_name, "campaign_name"), platform: "meta",
      spend_amount: money(row.spending ?? row.spend, "spend"), currency: code,
      metrics: { campaign_id: campaign, date_start: start, date_stop: stop,
        impressions: row.impressions ?? null, clicks: row.clicks ?? null, actions: row.actions ?? null },
      source_refs: [{ source, campaign_id: campaign, date_start: start, date_stop: stop }]
    } };
  });
  return { source, records };
}
