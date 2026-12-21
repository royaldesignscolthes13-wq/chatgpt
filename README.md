# RD CLOTH AI Business System

Phase 1 Supabase foundation is being set up here. The repository started empty, so this repository currently contains the database migration and setup notes; there was no existing website framework or design to preserve.

## Supabase project

- Project: `rd-cloth-unified`
- Project ref: `puazhfsvnpjwpgartpgg`
- Region: Asia Pacific (Mumbai)
- API URL: `https://puazhfsvnpjwpgartpgg.supabase.co`
- Current quoted project cost at creation: $0/month

Use the publishable key from Supabase project settings as `SUPABASE_PUBLISHABLE_KEY`. It is designed for client apps. Never put a secret/service-role key in browser code, `.env.example`, or Git.

## Phase 1 database

Migration: `supabase/migrations/20261221123300_rd_cloth_phase1_shared_schema_auth_rls.sql`

It creates shared employee, task, communication, memory, event, report, product, order, finance, stock, shipping, marketing, approval, audit, and settings tables. It seeds all 13 permanent RD employee profiles. All 17 public tables have RLS enabled. Anonymous access is revoked. Authenticated access is limited to sessions with a server-managed Supabase Auth `app_metadata.role = "owner"` claim; the audit log is read-only from owner sessions. Trusted server runtime access is reserved for Phase 2 and must keep the service-role key server-side.

The migration does not create fake business data or claim Shopify, Qikink, Meta, payments, shipping, or email services are connected.

## Authentication and protected pages

Supabase Auth is the identity provider. The repository has no app code or framework yet, so the website login UI and framework-specific protected routes must be added once the app framework is selected. Do not grant owner access from user-editable `user_metadata` or from an open signup form. Provision the owner's role claim only through a trusted admin/server action.

## Next

1. Select the website framework (or provide the existing app code).
2. Add the Auth UI and protected routes for that framework.
3. Provision the owner's Auth account safely.
4. Continue to Phase 2 only after owner approval.
