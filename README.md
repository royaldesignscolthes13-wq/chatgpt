# RD CLOTH AI Business System

## Phase 1 status

The repository was empty when setup began, so a small static owner portal and Supabase foundation were created. The site provides owner sign-in and a protected employee directory. Employee records are data profiles; they are not live AI workers yet.

## Supabase project

- Project: `rd-cloth-unified`
- Project ref: `puazhfsvnpjwpgartpgg`
- Region: Asia Pacific (Mumbai)
- API URL: `https://puazhfsvnpjwpgartpgg.supabase.co`
- Quoted project creation cost: $0/month

The browser uses the project's publishable key from `assets/supabase-config.js`. Publishable keys are intended for client apps. Never place a secret/service-role key in browser code or Git.

## Database and security

The first migration is `supabase/migrations/20261221123300_rd_cloth_phase1_shared_schema_auth_rls.sql`. It creates 17 shared tables and seeds all 13 permanent RD employee profiles. The second migration adds foreign-key indexes and optimizes the owner policies.

RLS is enabled on all 17 public tables. Anonymous access is revoked. Authenticated access requires a Supabase Auth token with a server-managed `app_metadata.role = "owner"` claim. The audit log is read-only for the owner. Security advisor returned no findings.

Orders, customers, finances, inventory, campaigns, and integrations contain no imported business data yet. Shopify, Qikink, Meta, payment, shipping, and email integrations are not connected.

## Sign-in

Open `index.html` and sign in using a Supabase Auth user whose app metadata has `role: "owner"`. There is no public signup form. Create the owner Auth user in Supabase, then assign the owner role through a trusted admin action. Never use user-editable `user_metadata` for access control.

The dashboard checks the signed-in user and reads the employee directory through the Supabase Data API, where RLS remains the data security boundary. Browser sessions use session storage and refresh through Supabase Auth. Employee status starts as `offline`; this reflects that no business runtime is running.

## Adding employees

To add an employee later, insert an employee profile row with a unique `slug`, name, department, title, and responsibilities. The shared directory will read it automatically. Future runtime agents, message routing, reports, and scheduled jobs are Phase 2.

## Phase 2

Wait for owner approval before adding the business AI runtime, integrations, event processing, and scheduled reports.
