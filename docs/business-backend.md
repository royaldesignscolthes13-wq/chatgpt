# Business backend integration

The business facade is `runtime/business-backend.mjs`. It accepts initialized database and AI clients and exposes employee, task and report queries, requests, selected department batches, scheduling and a one-job worker operation.

The OpenRouter text adapter is in `runtime/openrouter-text.mjs`. The suggested initial model is `z-ai/glm-5.3:free`. No live provider call has been made.

`runtime/report-runner.mjs` provides schedule and work-once commands with a supplied client module. The scheduling command enqueues due report periods in business_events using stable deduplication keys. The worker claims one job and records its outcome. Expired processing jobs are marked failed for review because a previous model call may already have completed. A worker must be invoked by a hosted process or scheduler. The repository alone does not run jobs.

Example invocation with an existing client module

```text
node runtime/report-runner.mjs schedule --clients <client-module>
node runtime/report-runner.mjs work-once --clients <client-module> --allow-model-usage
```

The client module supplies db, ai and model. The example does not start hosting or make a request by itself. Report generation may make one model call per profile, including RD HEAD. Confirm the available usage allowance before running it.

Remaining work includes the application HTTP host and dashboard wiring, a persistent hosted scheduler/worker, actual provider connection verification and end-to-end testing with business data. Image and video generation are deferred. Local tests do not establish live provider availability.

## Local HTTP host

`runtime/local-server.mjs` serves the existing website and business read routes locally using an initialized client module. It is a development host and is not ready for public deployment.

```text
node runtime/local-server.mjs --clients <client-module>
```

The client module must export an initialized `db`. AI operations additionally need `ai` and `model`. The HTTP routes currently expose read operations for employees, tasks, reports and approvals. AI execution remains available through the business facade and CLI.

The local HTTP integration test uses fixture data. In the current development environment its network request was blocked by the environment with EACCES. The route and HTTP adapter unit tests passed. Public hosting, dashboard end-to-end validation, provider calls and continuous scheduling remain outstanding.

## Conversation workspace

The dashboard includes an employee selector and conversation form. The local HTTP host accepts business conversation requests only when its supplied client module enables model usage. The default is disabled. The runtime composition helper is `runtime/runtime-clients.mjs`, which accepts initialized service clients.

Seventeen local unit tests passed using fixture clients. The separate local HTTP integration test previously encountered EACCES in the development environment. A live model response, public hosting and continuous worker operation remain unverified.

## Additional business workflows

See [business data import](business-data-import.md) for offline validation, insert-only imports and period totals.

The dashboard now lists stored Creative Studio and Video Studio records. These views show saved records and their state. They do not establish that generation providers, asset previews or rendering are available.

The continuous report process can be started by an operator with an initialized client module:

```text
node runtime/run-report-worker.mjs --clients <module> --allow-model-usage --interval-ms 60000 --max-jobs 1
```

Use `--once` for one cycle and optionally `--catch-up-days 0` through `31` to enqueue historical periods. Historical scheduling uses the configured local report time. Every period can require one model call per employee. Review expected usage before starting the worker. It stops gracefully on SIGINT or SIGTERM. Hosting, live provider calls and continuous operation have not been verified.

## Provider exports

```text
node runtime/convert-provider-export.mjs shopify input.json prepared.json
node runtime/convert-provider-export.mjs meta input.json prepared.json
```

Shopify input contains `source` and `pages`, an array of GraphQL responses with `data.products.edges` and/or `data.orders.edges`. Request product id, title, description, productType and status, and order id, createdAt, cancelledAt, displayFinancialStatus, displayFulfillmentStatus and currentTotalPriceSet { shopMoney { amount currencyCode } }. Include pageInfo { hasNextPage } and all pages. Orders use current total as recorded order amount. Fulfillment status is mapped to order status where no cancellation is recorded.

Meta input contains `source`, `currency` and `rows` with campaign_id, campaign_name, date_start, date_stop, spend and optional impressions, clicks and actions. Each campaign and date range becomes a separate internal record. The database default draft status describes the internal record, not the live campaign.

These commands transform files locally. They do not connect accounts or synchronize changes. Apply the resulting file using the import instructions after reviewing it. Existing IDs are skipped by the insert-only importer.

Provider references
- Shopify GraphQL Admin API https://shopify.dev/docs/api/admin-graphql/latest
- Meta Ads Insights https://developers.facebook.com/docs/marketing-api/insights/
