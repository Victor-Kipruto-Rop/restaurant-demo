# Authentication implementation and staging activation

## Status

Authentication-only work continued by owner request while Phase 01 remains open. Email and Google are the initial staging priority. SMS is explicitly disabled by configuration; its integration is tested only in an isolated simulator. No real provider communication or production change is authorized.

## Implemented

- Shared customer and staff login/register interface, email and Google OAuth integration, TOTP enrollment/challenge and one-time recovery codes, password reset, verified contact linking, and Google unlink after password and fresh MFA verification.
- Email OTP six-digit verification and ten-minute expiry, replacement after 60 seconds, throttling, and generic responses for duplicate registration or unknown password-reset identifiers. Delivery-failure paths fail closed.
- New additive migration for session IDs, coarse device labels, creation and activity timestamps, and security activity. Session tokens and token hashes never appear in account-security responses.
- Server-enforced absolute and idle expiry for customer, staff and bootstrap owner sessions. Account security supports individual and all-other-device revocation, current-device logout, activity review, recovery-code count and suspicious password-attempt indicators.
- Mandatory MFA continues on password and Google sign-in, with replay rejection. Contact changes require the original authenticated session; Google linking requires a still-active initiating session. Password resets revoke existing sessions and pending challenges. Role changes revoke affected staff sessions and pending challenges; only an owner may grant or modify manager access.
- Auth-specific response security headers, same-origin and JSON validation; no external provider calls during automated tests.

## Staging activation

1. Apply 0009_auth_session_security.sql to the isolated staging database after a verified backup/recovery point and confirm migration ledger and data integrity. The migration preserves the existing absolute session expiry; original session records receive non-secret management IDs.
2. Before deployment, configure the dedicated sending-only RESEND_API_KEY and AUTH_EMAIL_FROM on a verified sender. Do not reuse a different application's credentials.
3. Configure a dedicated Google web OAuth client and encrypted GOOGLE_CLIENT_SECRET; set GOOGLE_CLIENT_ID and exact PUBLIC_ORIGIN. Register the staging origin followed by /api/auth/google/callback as the exact callback URI and restrict test users during testing.
4. Keep AUTH_SMS_ENABLED=false. AUTH_EMAIL_ENABLED and AUTH_GOOGLE_ENABLED permit use only when required credentials exist. Do not enable payment or receipt-delivery providers.
5. Deploy only to staging using authorized Worker-scoped deployment access. Verify /api/auth/config, health, release marker, read-only smoke and browser flows. Real email recipient and Google test-user authorization are required before live tests. Keep current public demo unchanged.
6. For safe rollback, the migration adds columns/tables without deleting existing session records; verify the previous release against the migrated database before rolling back application code. Do not run destructive reverse migration on live data.

## Remaining acceptance gates

- Real email delivery and Google sign-in require authorized provider accounts and secure credential configuration; live verification is not established until actual authorized tests pass.
- SMS provider credentials explicitly deferred. No live SMS acceptance claimed.
- Tenant-wide data isolation, separate platform-admin authentication, invitation lifecycle, passkey option, key rotation, secure operator-assisted recovery, external suspicious-login alert delivery and complete Phase 01 gates are not accepted as complete.
- No other later roadmap phase is authorized by this work.

## Local acceptance results

- TypeScript type check and production static build: passed.
- Auth API: 89 verified checks, including simulated email, Google code/state handling, MFA, session lifecycle, and negative security cases.
- Runtime API: 35 checks passed; dining API: 68 checks passed; simulated payment regression passed.
- Fresh database and eight-to-nine migration recovery checks, deployment configuration, readiness, and backup encryption tests passed.
- Actual local HTTP service through isolated Miniflare D1/R2: readiness, assets, catalog, and unauthorized route checks passed.
- Playwright desktop (1440px) and mobile (390px): page smoke and email registration, verification, authenticator enrollment, recovery codes, account security, sign-out, and disabled SMS passed.
- No real provider calls, remote migrations, or new staging deployment were performed by these tests. Live provider verification remains pending.

## Staging deployment — 23 December 2026

Authentication release: `032717796299cc67c5bddc2d64512e3ab1083605`.

- Captured a current D1 Time Travel recovery bookmark before the additive migration. Preflight: eight existing migration ledger entries, zero customer/staff accounts or sessions, 48 menu items and zero foreign-key violations.
- Applied migration 0009 to the isolated staging database. The Studio initially recorded the ledger entry because its default Run action executes only the statement at the cursor; all nine schema statements were then applied in one successful transaction. Verified nine total migrations, four new session columns, four new schema objects, unchanged 48 menu items and zero foreign-key violations.
- Rebuilt the exact committed source against the staging origin; typecheck, static production build and asset checks passed. Uploaded through the guarded direct Wrangler deployment using a temporary Individual Workers Editor credential scoped to the single staging Worker. Revoked the token after upload and removed its temporary local copy.
- Live `/api/livez`, `/api/readyz` and `/api/health` returned HTTP 200 with the exact expected release. Database, media and runtime configuration reported healthy. Non-mutating HTTP smoke passed, including catalog, disabled-payment gate, page/assets routing, unauthorized staff rejection and invalid table rejection.
- Actual deployed desktop authentication page inspected: sign-in and registration tabs, confirm password, disabled registration without a configured email sender and disabled Google button verified. The original public demo returned HTTP 200 and was not modified.
- Live provider configuration returned email=false, phone=false, Google=false. This is the intended fail-closed state until the dedicated credentials are installed. No live email or Google login, SMS, or payment was attempted.
- The local 89-check API suite and desktop/mobile authentication browser tests passed before the release was built. The repeat automated live browser smoke attempt was blocked by a missing Chromium binary; the browser download returned HTTP 403. The manual deployed-page inspection is not a substitute for the mobile automation gate.
- Native CI/CD, scheduled encrypted remote backup/restore, monitoring alert delivery and application rollback drill are still open Phase 01 acceptance items.

Gate decision: **staging authentication code deployed and healthy; live provider activation and full Phase 01 acceptance remain open**. No production deployment or paid service was initiated.
