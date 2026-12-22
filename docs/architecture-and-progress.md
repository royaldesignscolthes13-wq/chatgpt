# RD CLOTH architecture and progress — 2026-12-21

## Current architecture

The `chatgpt` repository contains a static website (`index.html`, `dashboard.html`, `assets/`), Supabase migrations (`supabase/migrations/`), and Node.js business runtime modules (`runtime/`). The website and business runtime are separate execution surfaces sharing the Supabase database. The dashboard currently exposes the employee directory; it is not a deployed workforce worker.

Supabase project `rd-cloth-unified` was reachable through the connected integration during the audit. The project reference is `puazhfsvnpjwpgartpgg`. The database held 21 specialist profiles and one separate RD HEAD profile. All specialists reference RD HEAD. Existing profile records were retained while missing profiles were added. Each profile has a stored system prompt. Profiles alone do not mean an employee is running.

## Evidence and limits

The inspected business tables for products, orders, expenses, inventory, shipping, campaigns, reports, memory, tasks, messages and approvals contained no rows at the time of inspection. This means business performance cannot yet be measured from those tables. A connected database does not establish that Shopify, Qikink, Meta, email or payments are connected.

The business runtime contains name routing, bounded delegation, task records and report generation interfaces. Text provider adapters support OpenAI and Gemini SDK clients. Creative and video modules provide provider interfaces, local asset storage, script and storyboard preparation, and a rendering handoff. Provider calls require supplied clients and authorization callbacks. The actual provider accounts, generated media and production hosting have not been verified. The render helper requires FFmpeg and FFprobe. Local syntax checks passed for the updated modules. Earlier fixture tests passed with simulated clients; they are not live provider tests.

## Communication

Founder → RD HEAD → selected specialists → stored task outputs → RD HEAD → Founder. Shared company records supply department context. A direct named request can be routed to the relevant specialist. Delegation is bounded. A production queue, scheduled worker and complete dashboard controls remain to be delivered.

## Phase 1 foundation

The registry is populated, with separate prompts and reporting relationships. The existing website and records were preserved. Further work remains for full dashboard navigation, verified Founder sign-in, detailed per-tool permissions and end-to-end acceptance evidence. Security configuration and testing require separate review. Do not mark the phase complete from profile counts alone.

## Phase 2 plan

1. Finish the task queue, persistent worker, cancellation, safe retries and scheduling. Deploy only after the hosting and cost decisions are made.
2. Connect a selected text provider in the runtime, track usage and enforce configured budgets before calls. Verify real delegation with a controlled test.
3. Connect authorized business data sources, beginning with Shopify and the available fulfillment provider. Verify each integration independently.
4. Complete the product truth, creative asset approval and video production flow. Use approved product references, actual image/video files, a working renderer and manual quality review. Preserve versions.
5. Add dashboard views for tasks, reports, approvals, integration status, Creative Studio and Video Studio. Expose actual state and clear unavailable states.
6. Validate the acceptance scenarios with real data and record remaining limitations. No paid generation, live publishing or financial transactions were performed in this work.

## Founder input

Confirm access to the existing Founder account. Provide approved product images and the original logo through the project asset workflow. When ready for live generation, select a provider and spending limit, then configure its credential in the deployment secret manager. Do not share private keys in chat or commit them. No new paid service has been activated.
