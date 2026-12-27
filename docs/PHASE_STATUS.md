# Implementation phase tracker

Canonical roadmap: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), revision 1.4.
Current implementation phase: **02 — Tenant boundaries, authentication and access** (owner-approved revision 1.4; Phase 01 remains BLOCKED).
Last updated: 27 December 2026.

| Phase | Name | Status | Evidence / blocker |
|---|---|---|---|
| 01 | Cloudflare infrastructure and delivery pipeline | BLOCKED | Staging application deployed; nine migrations, HTTP smoke, rollback, scheduled readiness and native test-alert delivery verified; owner selected D1 Time Travel and deferred independent encrypted R2 backups; native build CI and repeat automated mobile/desktop verification remain open. |
| 02 | Tenant boundaries, authentication and access | BLOCKED | Implemented and deployed to three separate staging Workers with 11 migrations each. 337 counted local and 42 live HTTP checks passed; live provider, real-device, key-rotation and Phase 01 gates remain open. |
| 03 | Premium restaurant website and catalog | NOT STARTED | Existing 48-item catalog reusable; 43 new photos missing. |
| 04 | QR, shared dining sessions and table management | NOT STARTED | Existing table QR and basic order flow reusable. |
| 05 | Waiter and supervisor operations | NOT STARTED | Existing scoped queue reusable. |
| 06 | Kitchen Display System and preparation | NOT STARTED | Await prior gates. |
| 07 | Real-time operations and reliability | NOT STARTED | Existing polling baseline. |
| 08 | Payments, tip, split bills and reconciliation | NOT STARTED | Existing simulated PayHero/Paystack/cash integration baseline. |
| 09 | Digital receipts, delivery and invoices | NOT STARTED | Existing receipt outbox baseline; real delivery unverified. |
| 10 | Customer loyalty, service and support | NOT STARTED | Existing loyalty and reviews reusable. |
| 11 | Reservations, events and takeaway/delivery | NOT STARTED | Basic reservations/takeaway/delivery baseline. |
| 12 | Inventory, suppliers and costing | NOT STARTED | Await prior gates. |
| 13 | Analytics, financial and operational reporting | NOT STARTED | Existing dashboard baseline. |
| 14 | Tenant onboarding, SaaS subscriptions and platform admin | NOT STARTED | Await prior gates. |
| 15 | Premium UI, accessibility and cross-device verification | NOT STARTED | README gallery is illustrative rather than browser screenshots. |
| 16 | Production assurance, rollout and pilot | NOT STARTED | Await prior gates and explicit launch approval. |

## Baseline evidence (not phase acceptance)

- Commit: 3a96c977fc297e8ae8b64a20af5a823664fabcc2.
- Local migrations 0001–0008 exist; expanded catalog has 48 items in eight categories.
- Baseline typecheck and static production build passed.
- Local API evidence: 55 authentication, 35 runtime, 68 dining checks and simulated PayHero suite passed. No real external payments or messages were sent.
- No upgraded staging deployment, live merchant integration, production security review or genuine browser screens were verified.
- The existing public demo must remain unchanged until authorized deployment.

## Active phase 01 log

- [x] Record baseline commit, stack and successful local checks.
- [x] Phase 01 audit, implementation and [runbook](PHASE_01_RUNBOOK.md).
- [x] Separate local/development config, guarded generated staging config and non-deployable production template; disabled providers.
- [x] D1/R2 readiness with migration/schema/secrets checks, liveness, release ID and redacted request logs.
- [x] CI workflow, nonmutating HTTP/browser scripts, scheduled backup/monitor workflow definitions and recovery/rollback runbook.
- [x] Local typecheck, regression (55 auth, 35 runtime, 68 dining and simulated PayHero), static build, migration upgrade (all eight), isolated D1/R2 infrastructure, SQLite restore and static ASSETS test passed.
- [x] Authorized Cloudflare browser account access verified; isolated staging environment provisioned. No API token in workspace.
- [x] Created staging D1 restaurant-platform-staging (ID 1419b1e0-476e-422d-b0f1-a0e49a8c067c), with zero tables before migrations. Dashboard verified.
- [x] Created R2 restaurant-platform-staging-media and restaurant-platform-staging-backups; dashboard confirms public access disabled on both.
- [x] Created separate restaurant-platform-staging Worker shell, origin https://restaurant-platform-staging.kiprutovictor39.workers.dev. Initial Hello World is not application deployment.
- [x] Applied all eight repository migrations directly in authorized staging D1 Studio, transaction batches 25/25, 20/20, 52/52, 2/2; each includes Wrangler-compatible migration ledger writes. Pre-migration Time Travel bookmark captured. Live read-only checks: eight exact migration names, 48 items, eight categories, two branches, 13 dining tables with 13 QR tokens, 10 triggers, zero foreign-key violations. No real customer data or payment activity.
- [x] User authorized only narrowly scoped deployment credentials. Deployment script pins verified account, Worker, D1 ID and origin, deploys existing Worker only, with independent D1 migration administration. CI uses separate deployment and backup secret names.
- [x] GitHub MFA sign-in completed; staging environment ID 31768454300 created with exact feature/restaurant-platform branch rule. Account-owned Individual Workers Editor scoped to restaurant-platform-staging stored directly in encrypted GitHub environment secret CLOUDFLARE_STAGING_WORKER_TOKEN. Verified environment variables STAGING_D1_ID, STAGING_ORIGIN, CLOUDFLARE_ACCOUNT_ID and repository switch STAGING_DEPLOY_ENABLED=true. Deployment remains dependent on passing CI.
- [x] Encrypted staging Worker runtime secrets SESSION_SECRET, ADMIN_PASSWORD and MANAGER_BOOTSTRAP_EMAIL configured and verified by secret names/encrypted status; no values included in source. Generated bootstrap password requires controlled owner setup before staff access. Live application readiness not yet verified.
- [x] Cloudflare D1 Time Travel drill: separate disposable restaurant-platform-staging-recovery (ID 208ec100-46a0-4e42-a92d-30f97ab77f2a). Fictional fixture amount 1450 changed to 1; dashboard restored original bookmark 00000000-00000008-00005149-a0e06ad21760e85e2a2aee440fd80c05; read-only query confirmed 1450 restored. No live staging data restored or modified. This does not satisfy encrypted export/restore acceptance.
- [ ] Actual staging application deployment: not executed; only isolated Worker shell/configuration exists.
- [ ] Verify actual CI: authenticated GitHub Actions [run 51126024724](https://github.com/Victor-Kipruto-Rop/restaurant-demo/actions/runs/51126024724) annotation confirms: "The job was not started because your account is locked due to a billing issue." No test steps ran and deployment skipped. Account owner must resolve billing lock; no billing or plan changes made.
- [ ] Verify monitoring/alert delivery and active backup scheduling. GitHub schedule requires default-branch workflow or separate authorized scheduler; current staging environment is feature-branch-only. Worker logs enabled, but runtime log and alert evidence pending.
- [ ] Demonstrate remote encrypted backup/restore and Worker rollback on staging. Backup API credential and encryption key are not yet configured; do not reuse the individual Worker token or grant broad account permissions.
- [ ] Verify deployed staging release SHA, desktop/mobile browser and live HTTP smoke; local Wrangler dev server blocked by environment uv_interface_addresses error and Chromium binary not installed.
- [x] Existing public demo opened successfully at its original URL; original five-item catalog and reservation form visible, no changes made to its Worker. This is availability/visible baseline evidence, not a binary comparison of public deployment versions.
- [x] Re-ran local typecheck, 55 auth, 35 runtime, 68 dining, simulated PayHero, infrastructure and local SQLite recovery, production static build, seven static asset route checks and local migration status (no migrations remaining): all passed on updated scoped deployment code.
- [ ] Record complete remote evidence and gate sign-off.

## Native Cloudflare Builds migration — revision 1.1

- [x] Owner approved Cloudflare-native CI/CD and zero paid services, retaining original phase gates and least privilege.
- [x] Connected existing isolated staging Worker to Victor-Kipruto-Rop/restaurant-demo and selected feature/restaurant-platform; dashboard confirms Disable builds enabled. No deployment triggered by connection.
- [x] Inspected token selection: default original-demo user token has 27 permission groups across account/zone/user contexts. Native create token dialog only offers a name; account/zone/user policy UI does not verify single-Worker scope. Discarded unsaved enable/token changes; no broad token created or reused and no existing token changed.
- [x] Implemented native build verification and same-build release gating; explicit development config, fail-closed root staging name marker, manual-only GitHub fallback, tighter backup resource validation.
- [x] Local revision 1.1 checks passed: typecheck, 55 auth, 35 runtime, 68 dining, simulated PayHero, native context negative checks, D1/R2 readiness, migration/recovery, static export and seven HTML routes plus image asset. No actual native build/browser or remote execution.
- [ ] Native CI and deploy: unavailable until a verified single-Worker deployment credential can be selected by native Builds or a permitted equivalent executor is configured. Existing account-owned scoped token remains in GitHub environment; native Builds officially supports user tokens only. No paid service selected.
- [ ] Active backup scheduling, encrypted export/restore, monitoring alerts, rollback and live browser/HTTP verification.

### Continuation — 22 December 2026

- [x] Versioned continuation: commit `d3e43c4db0777134226b21c82bb92db941f517bb` contains native localhost HTTP smoke, backup crypto validation, encrypted object readback and runbook changes. The remote `/api/readyz` was opened after binding configuration; it still returns the shell's `Hello World!`, so the application health gate is **not** passed. Existing public demo remains available with its original five sample dishes and reservation form; no public Worker changes were made.
- [x] Cloudflare dashboard now confirms the isolated staging Worker has D1 binding `DB` pointing to the exact migration-verified database ID and R2 binding `MEDIA` pointing to the private staging-media bucket. D1 preview value was left unset (no reuse of the staging database by preview environments). This is a shell configuration deployment, not deployment of the restaurant platform application.
- [x] Staging observability settings saved: Logs enabled and Include Invocation logs disabled to avoid raw URLs (structured Worker logging remains configured). Builds still disabled; no existing public Worker or account-wide API token modified.
- [x] Re-ran typecheck; 55 authentication, 35 runtime, 68 dining and isolated simulated PayHero checks; local infrastructure and eight-migration recovery suite; production export; seven static route/asset checks. All passed. No real provider calls.
- [x] Added fresh Miniflare native asset-routing HTTP fixture and integrated it into Cloudflare pre-deploy and opt-in GitHub verification. Local HTTP test passed: readiness/liveness, disabled payment/receipt settings as currently enforced by readiness and catalog, catalog privacy, unauthorized staff 401, invalid QR 404, six HTML routes, image, and eight client JS bundles. Real localhost HTTP, not remote.
- [x] Factored authenticated backup encryption/decryption; verified random IV, canonical key validation, wrong-key/corrupt snapshot rejection, private no-overwrite restore output and SQLite fixture recovery. Remote backup script now requires a separate credential and verifies a ciphertext readback; not executed remotely.
- [ ] Browser smoke still unexecuted: system Chromium entry point is a dangling installation (binary absent) and no usable local browser executable is present. Native build requires browser installation and must fail closed if it fails.
- [ ] Inspected account alert configuration. Custom anomaly monitors exist but live application and verified destination/incident/recovery evidence are still absent; no alert subscription was created and no paid provider selected.
- [ ] Remaining remote acceptance remains unchanged: verified native build/least-privilege deployment, actual release SHA, live browser/HTTP checks, scheduled encrypted backup/remote restore, monitoring delivery and application rollback drill.

**Decision:** Phase 01 remains BLOCKED by native Builds credential compatibility (and historical GitHub Actions billing lock), pending application deployment, encrypted remote backup/restore, monitoring/alerts, rollback and live verification. Scoped Worker credential storage, runtime secret configuration and isolated Time Travel restore are verified. No Phase 02 work started. Local tests do not satisfy the remote acceptance gate.

## Active Phase 02 log — revision 1.4

- [x] Owner directed Phase 02 to proceed; Phase 01 remains blocked and all acceptance gates remain mandatory.
- [x] Added migration 0010 for physical tenant identities, ownership scopes, memberships, and single-use staff invitations. Preserved legacy Ember & Table records.
- [x] Origin-bound routing and separate tenant D1/provider credentials; mismatched, inactive and unknown partitions fail closed. Tenant session membership is enforced server-side.
- [x] Staff invitation acceptance uses the assigned contact, password chosen by the recipient, one-time OTP and mandatory TOTP. Renewal and revocation invalidate prior challenges. Branch-limited dashboards query only authorized rows.
- [x] Local two-tenant HTTP regression suite: 72 assertions passed, including overlapping business keys and credentials, invitation lifecycle, and suspicious login warnings; simulated delivery only. Existing 207 counted API assertions plus simulated PayHero, infrastructure, 10-migration recovery, production build and real local HTTP smoke passed. Browser automation was not run.
- [ ] Separate platform administrator security domain, passkeys where supported, operator-assisted recovery, and real external provider acceptance.
- [ ] Provision a second authorized staging tenant, safely apply migration and deploy the approved release, then repeat live and browser verification. No live deployment or migration performed for Phase 02.

- [x] Extend Phase 02 locally with isolated platform-admin control plane, passkey registration and sign-in plus mandatory MFA, two-operator assisted recovery, MFA encryption-key rotation support, migration 0011, UI and audit. 58 additional HTTP checks pass, including cryptographic passkey verification using a synthetic authenticator. Existing 279 counted HTTP/sandbox checks plus simulated PayHero, local infrastructure/operations, typecheck, static export and native HTTP smoke pass.
- [x] Owner approved isolated free-tier resources. Created two empty D1 databases for second restaurant and platform control, within the verified free D1 plan limits. No Worker deployments, schema import, separate media or real provider tests claimed at this checkpoint.
- [ ] Complete independently scoped live staging deployment and fresh/upgrade D1 migrations, real-device passkey and live provider verification, owner/manager recovery approval and security key custody/rotation rehearsal. Google console access and free SMS credentials are still unavailable. Native CI remains blocked; existing public demo unchanged.

**Decision:** Phase 02 is IN PROGRESS, not PASSED. Phase 01 remains BLOCKED; Phase 03 and production release remain locked. See [Phase 02 tenancy design and verification](PHASE_02_TENANCY.md).

## Required closeout record (copy for each phase)

- Phase number, status and roadmap revision:
- Scope and completed checklist:
- Commit SHA(s), migration(s), and environment:
- Test command/result and evidence:
- Live provider/browser evidence where required:
- Security/authorization checks and open defects:
- Backup or rollback/recovery evidence:
- User/owner approvals as required:
- Gate decision (PASSED or BLOCKED; reason):
- Next active phase (only if PASSED):


## Continuation — 24 December 2026 (supersedes earlier open-gate observations)

- [x] Staging application release deployed with 9 migrations and verified HTTP readiness, route/asset smoke, disabled payment and receipt delivery gates, and a staged deployment rollback drill. Public demo not modified by the staging deployment.
- [x] Local regression: 89 authentication checks, 15 email sandbox assertions, 35 runtime API checks and 68 dining checks; infrastructure, migrations, encryption, isolated restore and simulated alert tests passed. Live provider tests are a separate gate.
- [x] Independent staging readiness Worker deployed, scheduled five-minute probe observed healthy; Cloudflare native incident monitor configured with structured readiness event and unhealthy state filters. Actual test notification delivered. A forced live outage/recovery was not performed.
- [x] Owner selected built-in D1 Time Travel for interim staging recovery and deferred separate encrypted R2 exports. Live staging Time Travel controls report a seven-day retention window and a current recovery bookmark is available. Earlier isolated disposable D1 restoration drill passed. No live staging restore was performed.
- [ ] Native automated CI/CD: GitHub billing lock and native Cloudflare Builds credential compatibility remain blockers. Build connection is disabled; no broad token or paid plan authorized.
- [ ] Repeat automated deployed desktop/mobile browser coverage remains unverified; live HTTP smoke alone is not browser automation.
- [ ] Dedicated live Google OAuth credential configuration and sign-in remain pending; email delivery previously verified, with end-to-end authentication verification still open. SMS intentionally disabled.
- [ ] Independent encrypted R2 snapshots and an off-account restore remain deferred prior to production launch; the operations backup cron stays disabled. The absence of separate exports is a known resilience limitation.

**Gate decision:** Phase 01 remains BLOCKED by remaining CI and verification gates; the owner-approved Time Travel staging recovery criterion is met. No later phase unlocked. No paid service activated.


## Continuation — Phase 02 staging deployment (27 December 2026)

- [x] Local implementation complete for tenant boundaries, scoped membership, invitation/access controls, isolated platform plane, passkeys, assisted recovery and versioned authenticator encryption.
- [x] Typecheck, static build, 337 counted local HTTP checks, simulated PayHero, infrastructure, operations, all 11 migrations, recovery and native local HTTP smoke passed.
- [x] Deployed application release `e24920b47d807376f56e080e7c8a9b8c4e8d49c2` to independent Ember & Table, Harvest Table and platform-control staging Workers. Each has 11 verified migrations and no foreign-key errors. Primary upgraded after recording a Time Travel recovery bookmark; two new partitions initialized from fictional seeds. Passkeys enabled at all three origins.
- [x] 31 live nonmutating HTTP checks, 11 live synthetic HTTP checks (one unpaid isolated Harvest fixture, no real messages/payments), primary smoke, desktop browser sign-in/recovery and restricted platform sign-in verified.
- [x] All three temporary individually constrained Worker deployment tokens revoked. No paid plan or public demo changes.
- [ ] Complete real email OTP, recovery, staff invitation and live owner enrollment across environments; fresh temporary Resend key approval/provider setup pending. Google console HTTP 403; no free SMS credentials. Actual provider and physical-device passkey tests, mobile automated browser verification, live assisted recovery and key custody/rotation remain open. Shared static metadata/hero branding and initial control-plane hydration need polish.
- [ ] Phase 01 native automated CI remains blocked; no broad credential or paid service authorized.

**Gate decision: Phase 02 BLOCKED, Phase 01 BLOCKED, Phase 03 NOT STARTED.** Staging release and implementation are verified to the extent described, not full acceptance. See [Phase 02 staging closeout](PHASE_02_TENANCY.md#staging-closeout--27-december-2026).
