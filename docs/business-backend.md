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
