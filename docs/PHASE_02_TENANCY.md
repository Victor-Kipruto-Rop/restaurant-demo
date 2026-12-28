# Phase 02 — Tenant boundaries, authentication and access

**Status:** BLOCKED at acceptance. Implemented locally and deployed to three isolated staging Workers; not accepted. Owner directed Phase 02 implementation on 27 December 2026 under roadmap revision 1.4. Phase 01 stays BLOCKED, and Phase 03/production release cannot advance until both acceptance gates pass.

## Architecture and trust boundaries

- Each restaurant has an independent D1 database and a single immutable `restaurant_tenant` identity. Migration 0010 preserves the existing Ember & Table partition's records, IDs, foreign keys and verified sessions; it adds explicit tenant scope checks to owned tables and synchronizes account memberships. Business keys are unique inside a partition, not globally across restaurants.
- A request's canonical HTTPS origin is mapped to a preconfigured binding. The Worker verifies the database's own identity and active flag before any data/auth operation. Unknown origins, duplicate registry entries, disabled partitions, absent schemas and mismatched bindings fail closed. Client tenant headers, IDs and roles never select a database. The default restaurant stays on its existing origin.
- Each application handler receives only the selected database, media binding, and explicitly enumerated tenant-local credentials. Provider/owner secrets for additional tenants are never inherited from the default restaurant. Static UI is shared; sign-in and workspace identify the active tenant. Host-only cookies, same-origin POST checks, separate D1 token stores and verified membership prevent cross-tenant session, OTP, OAuth and receipt access.
- Roles: tenant owner, manager, supervisor, waiter and customer. Managers cannot create or modify managers; only tenant owners may do so. Supervisors and waiters require an active branch membership, and branch filters are applied in SQL before sorting or limiting. Customers cannot provision staff or obtain staff sessions. A platform admin is **not** a tenant role. Its separately restricted authentication/control plane is implemented as described below; this implementation does not expose a cross-tenant manager bypass.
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

## Follow-up — isolated platform plane and access hardening (27 December 2026)

- Migration `0011_access_hardening.sql` adds the immutable control-plane discriminator, platform health-check/access audit tables, passkey credentials and expiring single-use challenges, versioned MFA encryption events, and assisted recovery requests. The platform plane accepts only its independent bootstrap owner, verified email, mandatory authenticator MFA, passkeys (when enabled), recovery codes, and session management; restaurant data APIs and self-registration are denied. Platform verification checks only configured Workers.dev restaurant origins and public readiness/identity; no tenant DB, customer records, or tenant secrets are provided to the control plane.
- WebAuthn uses pinned SimpleWebAuthn server/browser versions; canonical HTTPS RP ID, origin, challenge, signature, user verification, counter, tenant membership and session binding are checked. Authenticating with a passkey still requires the existing authenticator or one-time recovery code. Registration/removal requires a fresh TOTP. Real-device verification remains an acceptance gate.
- Assisted recovery requires a fresh verified-contact OTP, independent owner plus active manager approval after an out-of-band identity review, fresh TOTP for both operators, a 24-hour cooling-off period, then a second OTP. A successful atomic claim invalidates sessions, passkeys, recovery codes, pending authentication challenges and Google linkage; fresh MFA enrollment is mandatory. Bootstrap owner recovery remains manual and cannot use the operator workflow. Operators must never collect the actual verification codes, passwords or authenticator secrets from members. The UI exposes explicit recovery references and operator decisions; the platform control plane cannot use restaurant recovery.
- MFA encryption rotation: set an independently generated 32-byte hex key as secret `AUTH_KEY_CURRENT` and a non-secret unique `AUTH_KEY_ID`; new MFA ciphertext is versioned (`v2`). For rotation, install the previous key as `AUTH_PREVIOUS_KEY` with `AUTH_PREVIOUS_KEY_ID` and the new key as current. Successful TOTP sign-in or step-up rewrites previous/legacy ciphertext using compare-and-swap. Keep both previous and current keys under owner-controlled custody. Before retiring a key, count legacy and old-prefix ciphertexts and outstanding enrollment challenges without exposing ciphertext, complete migration or explicitly recover remaining accounts, and verify backups/restores. Do not rotate `SESSION_SECRET` as if it were the MFA key: legacy ciphertext and recovery-code HMACs depend on it. A full signing-secret cutover requires separate planned re-enrollment/recovery-code reissue, session/challenge revocation, and tested recovery; live secret rotation has not been authorized or executed.
- Tests: 58 access-hardening HTTP checks using simulated provider email but independently generated P-256 WebAuthn signatures, replay/tampering/origin rejection, required second factor, prior/legacy MFA-key migration, isolated control-plane credentials and route guards, two-operator recovery (test clock cooling-off represented by fixture adjustment), session/passkey/recovery-code invalidation and new authenticator enrollment. Existing 89 authentication + 15 sandbox + 35 runtime + 68 dining + 72 tenant checks and simulated PayHero, Phase 01 infrastructure, 11 migrations, local encrypted restore and scheduled operations all passed; TypeScript, static export (including platform and recovery routes) and native local HTTP smoke passed. These are local tests, not live provider/browser acceptance.
- Two additional empty D1 databases were created in the owner's Cloudflare account on the free tier after explicit approval (D1 inventory before creation showed 2/10 databases, $0 billable usage, hard usage limits). Independent staging database identities must be initialized on pristine partitions before enrollment; no restaurant data or credentials may be copied. Live workers, bindings, release, provider delivery, and cross-origin verification remain pending until independently observed. No public deployment changes, billing changes, paid service, or broad credential authorization.


## Staging closeout — 27 December 2026

Application release: [e24920b](https://github.com/Victor-Kipruto-Rop/restaurant-demo/commit/e24920b47d807376f56e080e7c8a9b8c4e8d49c2). Three separately scoped Workers, each with an independently bound D1 database:

| Plane / tenant | Verified origin | Migrations |
| --- | --- | --- |
| Ember & Table | https://restaurant-platform-staging.kiprutovictor39.workers.dev | 0001–0011; upgrade |
| Harvest Table | https://restaurant-harvest-staging.kiprutovictor39.workers.dev | 0001–0011; fresh |
| Platform control | https://restaurant-control-staging.kiprutovictor39.workers.dev | 0001–0011; fresh |

- A pre-upgrade D1 Time Travel recovery bookmark was recorded for Ember & Table. All three migration ledgers contain 11 entries and integrity queries returned no foreign-key errors. The two restaurants have independent private R2 media storage; control has no restaurant media/database binding. Free-tier quota and existing billing state were checked. No paid plan or public-demo change.
- Independent bootstrap and signing secrets were installed for the two new Workers without copying existing credentials. Three individually constrained short-lived Worker deployment tokens were revoked after deployment. No persistent deployment credential was added for these Workers.
- Local verification: 337 counted HTTP assertions (89 authentication, 15 email sandbox, 35 runtime, 68 dining, 72 tenancy, 58 access hardening), simulated PayHero, infrastructure/operations, all 11 migrations/upgrade/restore, backup crypto, typecheck, production static build and actual localhost HTTP smoke passed.
- Live verification: 31 nonmutating HTTP checks across the three origins passed. 11 additional staging-only HTTP checks confirmed independent owner credentials reject cross-tenant passwords, unavailable email delivery fails closed, and one explicitly synthetic unpaid order in Harvest cannot be read on other origins or with an incorrect token. The synthetic unpaid order and unverified bootstrap account fixtures were retained; no payment or fulfillment initiated. Primary app HTTP smoke passed.
- Browser: desktop staging customer sign-in/register/recovery navigation, Harvest branding on the auth form, passkey option and restricted platform-owner sign-in were observed. Passkey flag now enabled on all three Workers. Real-device registration/assertion and automated mobile coverage remain unverified; static title and auth hero/footer still include Ember & Table branding in other environments, and the control sign-in initially shows the common layout before tenant resolution. APIs deny wrong-plane operations independently.
- Live email/Google/SMS remain disabled at runtime when credentials are missing. A fresh temporary sending-only Resend key requires explicit approval; the previous key was revoked. Google console returned HTTP 403; SMS is intentionally disabled until credentials. Staff and customer delivery, platform owner verification/MFA enrollment, real-device passkey, operator-assisted recovery on live staging, independent key custody and full live signing-secret rotation/recovery remain unverified.
- Run nonmutating checks: `RELEASE_SHA=<exact deployed SHA> npm run test:phase02:staging`. The synthetic suite is opt-in and requires private ephemeral independent bootstrap credentials; it creates an unpaid test order and must not be run against production. Do not run it if live email is enabled.
- Native CI remains blocked as recorded in Phase 01. The owner-approved staging Time Travel recovery criterion is satisfied; independent encrypted R2 backup is deferred. Both Phase 01 and Phase 02 gates remain BLOCKED. Phase 03 has not begun.

