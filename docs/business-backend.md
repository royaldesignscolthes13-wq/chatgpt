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
