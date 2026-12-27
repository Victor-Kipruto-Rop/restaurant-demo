# Phase 02 — Tenant boundaries, authentication and access

**Status:** IN PROGRESS, local implementation; not deployed or accepted. Owner directed Phase 02 implementation on 27 December 2026 under roadmap revision 1.4. Phase 01 stays BLOCKED, and Phase 03/production release cannot advance until both acceptance gates pass.

## Architecture and trust boundaries

- Each restaurant has an independent D1 database and a single immutable `restaurant_tenant` identity. Migration 0010 preserves the existing Ember & Table partition's records, IDs, foreign keys and verified sessions; it adds explicit tenant scope checks to owned tables and synchronizes account memberships. Business keys are unique inside a partition, not globally across restaurants.
- A request's canonical HTTPS origin is mapped to a preconfigured binding. The Worker verifies the database's own identity and active flag before any data/auth operation. Unknown origins, duplicate registry entries, disabled partitions, absent schemas and mismatched bindings fail closed. Client tenant headers, IDs and roles never select a database. The default restaurant stays on its existing origin.
- Each application handler receives only the selected database, media binding, and explicitly enumerated tenant-local credentials. Provider/owner secrets for additional tenants are never inherited from the default restaurant. Static UI is shared; sign-in and workspace identify the active tenant. Host-only cookies, same-origin POST checks, separate D1 token stores and verified membership prevent cross-tenant session, OTP, OAuth and receipt access.
- Roles: tenant owner, manager, supervisor, waiter and customer. Managers cannot create or modify managers; only tenant owners may do so. Supervisors and waiters require an active branch membership, and branch filters are applied in SQL before sorting or limiting. Customers cannot provision staff or obtain staff sessions. A platform admin is **not** a tenant role. Its separately restricted authentication/control plane remains a required follow-up; this implementation does not expose a cross-tenant manager bypass.
- Staff invitations store a digest only, expire after 48 hours, remain inactive until contact verification, and activate atomically exactly once. The intended recipient sets their own password and must complete TOTP enrollment before receiving a session. Renewal/revocation invalidate earlier challenges; owner/manager actions are audited. The UI copies a private link for the manager to deliver to the intended staff member; it never sends unapproved messages.
- Existing TOTP, recovery codes, verified contacts, password reset, Google OIDC/PKCE, session revocation and security activity remain supported. Repeated failed-password attempts surface an in-app suspicious-activity warning scoped to the account. Real provider delivery and Google OAuth remain unverified where credentials are absent. No MFA bypass or artificial success is added.

## Tenant provisioning (staging only, before deployment)

1. Retain the existing single-tenant storage and verified D1 recovery window. Take a pre-migration Time Travel bookmark and verify migration in an isolated clone first. Never apply it to the public demo or production.
2. For a second staging tenant, explicitly authorize and provision a **new**, independently bound D1 database and private media bucket; never copy another restaurant's customer, staff, session, payment or order data. Run migrations 0001–0010 on the new database and set its unique tenant ID + name **before** creating accounts or orders. A new test partition starts from fictional seed data. Configure `restaurant_tenant` and `settings.restaurant_name` consistently. The database guard rejects reassignment after real activity or from a non-default tenant.
3. Bind the new D1 using a unique name such as `TENANT_HARVEST_DB` and private R2 as `TENANT_HARVEST_MEDIA`. Set the primary `PUBLIC_ORIGIN` to the exact original HTTPS origin and register a second exact canonical HTTPS origin mapped to that binding. Example **non-live** registry:
   
   ```json
   [{"id":"harvest-table","origin":"https://harvest.example.test","binding":"TENANT_HARVEST_DB"}]
   ```
   
   No trailing slashes, paths, wildcards, duplicate IDs or duplicate origins. The first implementation allows up to 20 additional explicitly provisioned partitions per Worker; this is a conservative implementation choice, not a forecast of provider capacity. Future automated tenant provisioning is Phase 14.
4. Configure independent prefixed encrypted values (`TENANT_HARVEST_SESSION_SECRET`, `TENANT_HARVEST_ADMIN_PASSWORD`, `TENANT_HARVEST_MANAGER_BOOTSTRAP_EMAIL`; optional tenant-specific provider secrets and flags). Keep payment/card/receipt providers disabled during staging. Never reuse secrets from another tenant, commit values, or expose credentials in logs. Configure a dedicated test OAuth callback at that tenant's exact canonical origin only if approved. An unset provider remains disabled.
5. The existing guarded deployment generator deliberately pins the original staging resources and **does not provision or deploy additional tenant bindings**. Before enabling a secondary staging origin, revise that configuration with exact separately approved binding IDs/routes, run migration/readiness checks, and retain least privilege. No broader token or paid service was issued for this phase.

## Verification and gate

Run:
```sh
npm run typecheck
npm run test:phase02
npm run test:platform
npm run test:phase01
npm run build:platform
npm run test:local-http
```

Verified locally on 27 December 2026: **72 tenant HTTP assertions passed**; typecheck, the prior 207 counted API regressions plus simulated PayHero, infrastructure and 10-migration recovery, encrypted backup simulation, production build and actual local HTTP smoke all passed.

The two-tenant test creates two separate local D1 databases with overlapping branch, table, menu, staff username and customer contact values. It exercises tenant routing and mismatches, independent provider credentials, actual application OTP/MFA handlers with **simulated provider delivery**, cross-tenant QR/order/session/OTP access denial, branch membership revocation, invitation lifecycle and tenant-local suspicious login warnings. No external email, SMS, OAuth, payment or provider calls were made in this local test.

Existing authentication (89), email sandbox (15), runtime (35), dining (68) and simulated PayHero checks, migration/backup recovery, operations and HTTP smoke must remain passing. The static build and local HTTP smoke were verified; automated desktop/mobile browser verification was not run in this environment.

Remaining mandatory work: separate platform administrator auth/control-plane role, staff and customer live provider verification including Google and deferred SMS, operator-assisted recovery and safe secret/key rotation policy, passkey option where supported, independent staging tenant provisioning/migration/deployment and end-to-end browser acceptance. This is a working local tenancy and invitation foundation, not a claim that either phase is passed.
