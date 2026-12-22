# Business data import and period totals

Import a JSON file from an authorized business export without connecting an external platform. This does not fetch Shopify, Qikink or Meta data.

Example input with illustrative values only:

```json
{
  "source": "example-export",
  "records": [
    { "type": "products", "key": "product-1", "data": { "name": "Example T-shirt", "sku": "EX-1" } },
    { "type": "inventory", "key": "stock-1", "data": { "product_key": "product-1", "available_quantity": 3 } }
  ]
}
```

Run the dry run first. It validates and lists IDs without accessing the database.

```text
node runtime/import-business.mjs export.json
node runtime/import-business.mjs export.json --apply --clients <client-module>
```

The client module must export an initialized Supabase db. Apply inserts only. Existing IDs are reported as exists and are never updated. Review those records separately if the source has changed. An error can leave earlier rows inserted. Resolve the error and rerun to skip already inserted IDs. Use a consistent source and key across exports. Inventory product_key and shipping order_key refer to keys in the same source. Existing records created by other tools may need a separate mapping.

Supported types are products, orders, expenses, inventory, shipping_records and marketing_campaigns. The field list is in runtime/business-import.mjs. Do not mark expenses verified without checking the source. Import does not send external requests except through the explicitly supplied database client on apply.

Period summaries read paginated order and expense records for the requested date range. Recorded order amounts include all statuses and are not verified receipts. Unverified expenses are excluded. Currency totals are kept separate. Profit requires complete costs, refunds, fees and payment reconciliation and is not inferred from these totals.

## Product and design rankings

Shopify conversion stores the external product ID and source in product metadata. Include order `lineItems { edges { node { product { id } currentQuantity } } pageInfo { hasNextPage } }` in the export. Include all line items for each order. An order with missing pagination information or more pages is excluded from rankings.

Rankings use current recorded units in paid, non-cancelled orders with complete line items. Unmatched or ambiguous product IDs are excluded and counted. Design rankings require a recorded design_name. This is a unit ranking and does not measure profit or advertising attribution. Recent conversation summaries use the preceding 30 days in UTC. Period reports use the requested period.

The importer skips existing IDs. Previously imported products and orders will need a separately reviewed update to add missing metadata and line items. No automatic update is performed.
