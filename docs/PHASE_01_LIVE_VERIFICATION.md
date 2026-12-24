# Phase 01 — staging verification update (23 December 2026)

## Live release rollback exercise: passed

- Existing staging authentication release `032717796299cc67c5bddc2d64512e3ab1083605` was serving 100% of staging traffic.
- Rolled staging traffic back to the previous release `e3c010d521d7668e63c7d155c8765ebf20a43138`. The previous release returned HTTP 200 readiness with the expected release marker and database, media and configuration checks healthy.
- Restored 100% of staging traffic to the current authentication release. Liveness and readiness returned HTTP 200 with the expected current release marker and healthy dependencies.
- The public demo returned HTTP 200 after this exercise. No database/schema rollback or public-demo deployment was attempted.
- The additive migration 0009 remains applied. See [authentication verification](AUTHENTICATION_VERIFICATION.md) for deployment and migration evidence.

## Provider security and live verification

- The owner authorized a single staging test recipient and Google OAuth test account, with the Resend free testing sender if no restaurant sending domain exists.
- The provider account has an unrelated verified domain. Resend's sending-only key dialog does not offer a testing-sender-only domain scope. Do not use an existing unrelated key or sender; a new key with broader scope than the testing sender requires separate approval.
- The authentication implementation now supports `AUTH_EMAIL_TEST_RECIPIENT`. It fails closed for a resend.dev sender unless a valid single recipient is configured, and blocks requests to other addresses before creating an OTP challenge or making provider requests. An explicitly configured recipient also restricts a verified sender. Configure the address as an encrypted staging secret and never commit it. This guard affects authentication verification email, not the separate receipt-delivery integration (which remains disabled).
- Google Cloud Console returned HTTP 403. No OAuth client or client secret was created. Configure a dedicated web client in an authorized Google Cloud project, use the staging origin plus `/api/auth/google/callback` as exact callback, and store `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` only in staging runtime secrets. Keep the Google app in testing mode with only the authorized test user. Do not reuse another application's OAuth client.
- SMS remains disabled; payments and receipt delivery remain disabled. Actual provider delivery and real OAuth sign-in are separate acceptance gates, not established by mock-provider tests.

## Remaining Phase 01 gates

- Automated CI/CD is not demonstrated: GitHub Actions billing lock and native Workers Builds incompatibility with the permitted single-Worker account-owned token. No broad credential or paid plan should be enabled.
- Remote scheduled encrypted backup, authenticated readback and separate recovery D1 restore are still unverified. Existing Time Travel recovery point and isolated restore tests do not establish the separate encrypted backup gate.
- Independent scheduled readiness probe, load/error monitoring and an actual alert/recovery notification remain unverified.
- Repeat automated desktop/mobile smoke for the deployed release remains unverified because the Chromium download returned HTTP 403. Previous isolated browser and actual deployed desktop checks passed.

Phase 01 remains open. Live rollback acceptance is now complete, and the public demo remains untouched. No later phase is unlocked.

## Proposed separate operations Worker — locally implemented, not provisioned

The standalone `worker/operations.ts` and non-deployable `wrangler.operations.template.json` provide a staging-only alternative to account-wide D1/R2 API credentials. The public fetch handler always returns 404. The template has a placeholder D1 ID and origin and no enabled cron schedules; these must be replaced and verified explicitly before any deployment.

- Snapshot: one D1 batch captures the expected migration-0009 schema, app tables, migration ledger and sequence counters; unexpected tables and bounded row/size overflow fail rather than produce incomplete snapshots. SQL data is serialized before reinstalling triggers, preventing trigger-generated duplicate records. AES-256-GCM uses the existing ETB1 encrypted format; private R2 object storage is followed by authenticated readback. Unique object names avoid overwriting a prior verified backup. Scope is a small synthetic staging database, not a general scalable production backup solution.
- Monitoring: verifies independent HTTPS readiness status, expected staging environment and release marker; records redacted status/latency and sends deduplicated incident/recovery alerts only if separately approved Resend credentials and recipient are configured. Failed alerts are bounded to three attempts per status transition; absence of provider credentials is explicitly logged.
- Local Miniflare integration verified encrypted R2 object readback and restored the authenticated snapshot into a separate SQLite database, including 48 items, nine ledger entries, special characters, triggers, referential integrity and schema change rejection. Simulated readiness failure and recovery produced exactly two expected alert attempts. No actual provider call was made.
- Before activation: obtain owner approval to provision the isolated ops Worker, retain the generated 32-byte encryption key in a secure off-account vault, verify exact staging D1 and private R2 bindings, configure Standard storage and lifecycle for the `ops-snapshots/` prefix (e.g. 30 days), review account-wide free-tier consumption and ensure no paid service or broad token. The free Workers plan has a very small scheduled CPU budget; verify real cron execution and resource usage before treating this design as operational. Do not rely on a locally passing snapshot test as proof of live free-tier feasibility.
- Only after verification, configure the five-minute readiness cron and nightly snapshot cron (02:00 UTC). Check actual logs and encrypted object readback, restore on a separate disposable recovery D1, verify integrity and row counts, and deliver actual approved incident and recovery messages. Do not create a synthetic live failure on the restaurant public demo. Do not enable an alert email address without explicit notification approval.
- Restore guidance: authenticate/decrypt using the existing private decrypt script and never execute decrypted SQL on staging or production. The SQL snapshot has been tested on SQLite; D1 import compatibility and the disposable remote restore remain an explicit gate.

No backup or alert service has been enabled remotely by this work.
