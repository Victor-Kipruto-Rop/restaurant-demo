# Ember & Table — Full implementation roadmap

**Revision:** 1.5 (28 December 2026)
**Scope:** Kenya-first, premium, multi-restaurant digital dining and restaurant operations platform.  
**Canonical tracker:** [PHASE_STATUS.md](PHASE_STATUS.md)  
**Baseline:** feature/restaurant-platform, commit 3a96c977fc297e8ae8b64a20af5a823664fabcc2.

Revision 1.1: owner approved replacing GitHub Actions with Cloudflare Workers Builds on the free tier; GitHub remains version control. Phase 01 gates, scope, staging isolation and least-privilege restrictions are unchanged. No paid services or broad account access authorized.

Revision 1.2: authentication implementation is authorized to continue while Phase 01's automation, alerting, backup and rollback gates remain open. This is a narrowly limited exception for authentication work in Phase 02, not Phase 01 acceptance or authorization to begin other later-phase features. Initial staging provider priority is email and Google OAuth; SMS must remain disabled until authorized credentials are supplied. See the separate [authentication verification record](AUTHENTICATION_VERIFICATION.md) and [staging release record](STAGING_RELEASE_VERIFICATION.md). All other gates and staging/production separation remain unchanged.

Revision 1.3: on 24 December 2026 the owner explicitly selected built-in Cloudflare D1 Time Travel as the interim staging recovery mechanism and deferred independent encrypted R2 database exports. The staging backup gate is now a verified current Time Travel recovery window and an isolated restore drill; the independent export, owner-controlled recovery key and tested off-account recovery remain deferred requirements before production authorization. No paid service or wider credential scope is authorized. Other Phase 01 acceptance gates are unchanged.

Revision 1.4: on 27 December 2026 the owner directed Phase 02 to proceed despite the outstanding Phase 01 gates. Phase 01 retains BLOCKED; Phase 02 implementation may proceed, but neither Phase 02 acceptance nor Phase 03 may advance until all mandatory gates, including the remaining Phase 01 verification, pass. No production changes, wider credentials, paid services, or unverified provider acceptance are authorized. Phase 02 uses physically separated tenant D1 partitions with a verified singleton tenant identity and an origin-bound registry; existing Ember & Table records remain in their original partition.

Revision 1.5: on 28 December 2026 the owner directed Phase 03 to proceed after being informed that Phase 01/02 gates remain blocked and asked to approve an implementation-only exception. Phase 03 implementation may begin on the feature branch and isolated development fixtures. Phase 01/02 remain BLOCKED, all earlier mandatory acceptance tests remain required, and Phase 03 cannot be marked PASSED or unlock Phase 04 until those gates and its own acceptance pass. No production, paid services, broader credentials or live mutations are authorized by this revision.

## 1. Objective and boundaries

Deliver a production-grade restaurant platform with customer, waiter, supervisor and manager roles, plus least-privilege kitchen, delivery and platform-admin roles where required. The customer can scan a table QR, select food/quantities and diners, submit the order, track service and pay through M-Pesa via PayHero, hosted card checkout via Paystack, or cash. The system generates a private receipt, delivers it through opt-in email/SMS/WhatsApp, accepts feedback and tips, and supports full restaurant operations. The later commercial release supports independent restaurant tenants.

The existing application is an implementation baseline, **not a production release**. The 48-item menu, migrations 0001–0008, role-scoped order operations, account verification and mandatory TOTP, payment integration logic, receipt outbox and automated tests exist. On the baseline, type checking and production build passed; the auth suite reported 55 checks, runtime suite 35, dining suite 68, and the simulated PayHero suite passed. External providers were simulated. No upgraded live Worker or production D1 binding has been verified. Real restaurant content, individual food photos, browser screenshots and operational sign-off are not complete.

## 2. Fixed architecture and principles

- Keep the current Next.js static frontend and TypeScript Cloudflare Worker API, D1 and schema migrations. Use R2 for media/approved exports and Durable Objects or an equally verified Cloudflare-compatible realtime mechanism where phase 07 requires them. Keep credentials in encrypted Worker secrets. Preserve existing working routes, data and order flows.
- Adopt tenant boundaries **before** adding new operational modules: platform administrator, restaurant tenant, branch, table, and customer ownership. Design an explicit migration from seeded demo data, tenant-scoped keys and constraints; no dynamic trust of client-supplied tenant or role. Enforce authorization in server handlers and queries.
- Payments: never accept a client-supplied amount or paid status. Provider status/webhook verification, unique identifiers, idempotency, immutable transaction records, reconciliations and auditable overrides. No card numbers stored. No real charge or external delivery without explicit authorization and configured provider accounts.
- Authentication: required contact verification, strong passwords, signed OIDC validation and MFA, role-restricted sessions, rate limits and safe recovery. No username-only legacy bypass. Implement least-privilege platform access without exposing one restaurant's data to another.
- Customer data: minimal collection, consent and retention, scoped private links, redacted logs. Actual policy and compliance decisions must be verified against applicable requirements before launch.
- Design: consistent cream/green premium theme, responsive mobile-first QR experience, accessible interactions, no placeholder functionality presented as working. Photos must be owned/licensed and accurate or clearly identified as illustrative.
- Operational integrity: transactions/state transitions and audit trails, safe schema migrations, backups, observability, retry/outbox, timeouts, manual escalation and recovery. No destructive production operation without a verified backup and explicit authorization.

## 3. Non-negotiable execution protocol

1. Work on the **first non-PASSED phase** in PHASE_STATUS.md, except the explicit implementation-only revisions 1.4 and 1.5 above. No skipped phase, silent regrouping, speculative later-phase implementation or parallel unrelated phases. A phase may contain multiple coherent subtasks/commits.
2. At the start of a phase, read the plan, tracker and repository, assess existing code and gaps, document its checklist and acceptance tests. Preserve prior functionality; treat previously written code as reusable baseline, not automatic phase completion.
3. Implement every requirement for the current phase end to end: UI, API, persistence, relationships, authorization, validation, audit/logging, failures, recovery, documentation and tests as applicable. No fake buttons, hard-coded success, simulated provider results disguised as live, or unlabelled mockups. A local mock is valid only for tests clearly described as simulated.
4. Run typecheck, the complete regression suite, production build, new phase-specific positive/negative tests, and relevant browser tests. For deployment/provider requirements, verify actual staging results, not only an HTTP mock. Explicitly document any unsupported, failed or unexecuted check.
5. Record evidence and completion per acceptance gate in PHASE_STATUS.md: commit and migration IDs, commands/results, screenshots where relevant, staging environment and date, redacted provider/observability evidence, manual sign-off and remaining issues. Commit the work and evidence to the feature branch. Keep secrets and private customer/merchant information out of evidence.
6. Statuses: NOT STARTED, IN PROGRESS, BLOCKED, READY FOR VERIFICATION, PASSED. Only PASSED unlocks the next phase, apart from the owner-approved implementation-only exceptions in revisions 1.4 and 1.5. Outstanding gates remain mandatory for acceptance. Failed tests or missing credentials, approvals, browser access, or critical operational evidence are blockers; do not waive them. Work on other items within the same phase while awaiting access, then report exact missing dependency. Do not bypass sign-in, security or account boundaries.
7. Each phase closes only after every checklist item and acceptance gate passes with evidence, with no unresolved critical/high-severity defects. If a defect invalidates a prior gate, reopen that phase and freeze later work until repaired. Ask before actions involving real payments, production migration, live customer communication, paid services or irreversible changes.
8. A material expansion or changed requirement needs an explicit revision to this roadmap, documented user approval, revised acceptance criteria and tracker. Ordinary small fixes needed for the active phase are allowed. Estimate effort per phase after inspection; do not promise dates without dependencies.

### Common phase exit checklist

- [ ] All phase deliverables implemented, integrated and reviewed.
- [ ] Database migrations tested on blank and appropriate upgraded staging data; rollback/recovery or forward repair documented.
- [ ] Authentication, authorization, input validation, data isolation, failure and recovery tests pass where relevant.
- [ ] `npm run typecheck`, `npm run test:platform`, `npm run build:platform` pass; new phase tests run and results recorded.
- [ ] Relevant desktop/mobile browser and live staging checks pass with real provider evidence if required.
- [ ] No secrets, real personal data, critical defects or disabled functionality represented as complete.
- [ ] Documentation, screenshots where relevant, versioned commit, and tracker evidence updated.
- [ ] Phase marked PASSED only after the phase-specific acceptance gate and any required user approval.

## 4. Phase-by-phase implementation

### Release A — Secure infrastructure and platform foundations

#### Phase 01 — Cloudflare infrastructure and delivery pipeline
Deliverables:
- [ ] Audit existing branch, migration history, dependencies, runtime routes, tests, CI, and existing public demo; document baseline and known limitations.
- [ ] Create separate development, staging and production configuration; provision staging Worker and D1; preserve existing public demo and production data.
- [ ] Configure D1 binding, migrations, explicit secret inventory, environment validation, HTTPS origin, CI checks, health/readiness, structured redacted logs, and alerting.
- [ ] Provision media storage foundations (R2) with private defaults and scoped access; separate staging/production resources.
- [ ] Configure automated D1 Time Travel recovery and tested isolated restore, deployment rollback, and basic load/error monitoring. Independent encrypted export is deferred for staging under revision 1.3. Production provisioning/deployment waits for authorized launch.
- [ ] Deploy staging via Cloudflare Workers Builds using the GitHub feature branch, record URL and exact version; set payments/delivery disabled by default.
**Acceptance gate:** Fresh and upgraded staging migration verification; valid isolated DB, deployed Worker serving intended routes with static assets, health/readiness checks and live browser smoke checks; CI and backup/restore/rollback demonstrated. Existing public deployment remains unaffected. No provider payment required in this phase.
**Dependencies:** User's authorized Cloudflare account, staging resources and available browser.

#### Phase 02 — Tenant boundaries, authentication and access
Deliverables:
- [ ] Introduce restaurant tenant and membership schema; migrate existing seeded records, branch/table/order/payment/receipt/review relations, enforce tenant-specific keys and API authorization. Use one isolated D1 partition per tenant, server-configured canonical HTTPS origins, independently scoped credentials and fail-closed partition identity checks.
- [ ] Finalize customer, waiter, supervisor, manager, platform-admin and optional kitchen/delivery permission matrix; protect branch-level actions. Platform admins use separately restricted authentication and audited access; tenant users cannot assign platform privileges.
- [ ] Wire verified email/phone/Google login, shared login/register page, mandatory TOTP, recovery codes, password and contact reset, owner bootstrap and staff invitations. Configure Resend, Africa's Talking and Google OAuth; verify real staging delivery.
- [ ] Add device/session listing and revocation, suspicious login alerts, passkey option where supported while maintaining MFA policy, safe operator-assisted recovery, secret rotation and audit trail.
- [ ] Enforce security headers, cookie/CSRF protections, rate limiting and validation; test account linking, OAuth replay, role escalation and tenant isolation.
**Acceptance gate:** Two independent tenants with overlapping branch/table labels cannot access each other's data or credentials; live email/SMS and Google sign-in verified; staff and customer MFA paths, recovery and session revocation pass; role matrix tested; no registration privilege escalation.
**Dependencies:** Full Phase 02 acceptance requires Phase 01, provider sandbox/authorized accounts, verified sender, OAuth configuration. SMS remains disabled until credentials are supplied; provider and tenant isolation acceptance gates are not waived.

#### Phase 03 — Premium restaurant website and catalog
Deliverables:
- [ ] Real restaurant brand/business information configurable per tenant; landing, menu, story, branches, reservation and contact navigation; retain premium visual identity and responsive layouts.
- [ ] Expand and verify the 48-item seed menu with dish-specific licensed/generated accurate photos; R2 uploads, file validation and access; categories, translations, search, dietary/allergen fields.
- [ ] Menu variants, portions, addons, combos, ingredient/allergen metadata, branch pricing, time-based availability, sold-out status, recommendations, manager CRUD.
- [ ] Server-side authoritative pricing and selected modifiers; order snapshots preserve historical names/prices. Ensure inaccessible/unavailable items cannot be ordered.
**Acceptance gate:** Manager creates/modifies a dish and photo, controls branch/time availability; customers search/filter and order valid variants at correct server prices on phone/desktop; existing menu and order history remain intact; no misleading imagery.
**Dependencies:** Phase 02, licensed photo assets or explicitly labelled generated images.

### Release B — Complete digital dining operations

#### Phase 04 — QR, shared dining sessions and table management
Deliverables:
- [ ] Tenant/branch-specific non-guessable QR table tokens, rotation/revocation, printable QR cards/PDF exports with table/branch names, physical scan test.
- [ ] Floor plan, table state/occupancy, seating capacity, guest count and optional guest labels, table session lifecycle and multi-device shared cart/order ownership; prevent cross-table/previous-session access.
- [ ] Individual guests, additional orders during same session, order customization, shared versus personal bill allocations; persist item assignments for later payment splitting.
- [ ] Call waiter/request bill, staff notifications, table transfer/reassignment, abandoned session cleanup, privacy and accessible mobile checkout.
**Acceptance gate:** Scan physical printed QR; multiple guest phones safely add to one table session, order/track separate and shared items, request service and additional food; rotation invalidates previous QR, other tables cannot view order; bill allocation totals deterministically match server totals.
**Dependencies:** Phase 03.

#### Phase 05 — Waiter and supervisor operations
Deliverables:
- [ ] Branch-scoped queue with current table, guests, quantities, notes and item-level statuses; assignment/reassignment and atomic acceptance.
- [ ] Staff shift/workload management, table transfers, supervisor approval for restricted cancellations/adjustments, escalation for delayed service, complaint/incident logs.
- [ ] State machine from received through accepted/preparing/ready/served; prevent skipping unauthorized states and prevent payment before serving for dine-in; record timestamps and audit.
- [ ] Waiter dashboard, supervisor oversight, staff service metrics and tip attribution records; retain manager visibility without cross-tenant leakage.
**Acceptance gate:** Two waiters cannot claim the same ticket concurrently; supervisor can assign within own branch; valid state changes update customer view, audit trail and staff reports; unauthorized transitions/branches denied; served-before-payment enforced.
**Dependencies:** Phase 04.

#### Phase 06 — Kitchen Display System and preparation
Deliverables:
- [ ] Dedicated kitchen permission role and KDS views with station routing, tickets, timers, preparation notes, allergens, priority, delays and order/item readiness.
- [ ] Kitchen and waiter synchronization, handling of order cancellations/amendments, printer-safe ticket rendering and printer integration with retry/duplicate prevention.
- [ ] Kitchen throughput and preparation-time metrics; staff training workflow and access separation.
**Acceptance gate:** A table order produces the correct kitchen tickets; kitchen staff mark items ready, waiter sees readiness and marks served; cancelled/amended items reconcile; users outside kitchen scope cannot modify prep; test supported printer or approved staging device.
**Dependencies:** Phase 05, supported test printer for printing requirement.

#### Phase 07 — Real-time operations and reliability
Deliverables:
- [ ] Implement authenticated tenant/branch/table-scoped realtime subscriptions (e.g. Durable Objects + WebSocket/SSE) for order, kitchen, waiter, table and service events.
- [ ] Durable event IDs, versioning, reconnect/replay or authoritative refetch, polling fallback, duplicate and out-of-order protection, notification badges/audio with user preferences.
- [ ] Offline/reconnect behavior: read-only cached content may be shown, never falsely claim submitted order or payment; idempotent retry with server acknowledgement.
**Acceptance gate:** Two customer/staff/kitchen clients receive authorized events; dropped/reconnected clients recover missing updates and do not duplicate orders; unauthorized subscriptions fail; load test and failure recovery documented.
**Dependencies:** Phase 06, realtime Cloudflare resources.

#### Phase 08 — Payment, tip, split bills and financial reconciliation
Deliverables:
- [ ] Configure and test authorized PayHero M-Pesa STK Push merchant/channel, Paystack hosted card checkout and cash collection; server verifies transaction status, signatures/webhook authenticity where supported, amount/currency/reference and duplicate results.
- [ ] Split bills by guest/item/amount, mixed methods, partial settlement, optional tips, exact balance, immutable allocation records and cash approvals; no overpayment or double settlement. Handle failed, expired, delayed and ambiguous attempts.
- [ ] Refund/void requests with supervisor/manager permission, provider-specific authorized refund execution and evidence, disputes, audit/reversal entries, shift cashier opening/closing and cash variance.
- [ ] Reconciliation queue, daily settlement report, retry state, exception resolution and financial access controls. Merchant-specific configuration must be isolated per restaurant.
**Acceptance gate:** Real authorized test M-Pesa and card transactions reconcile with provider records; manually confirmed cash and mixed split bills settle exact amounts; failure, timeout, duplicate or mismatched callbacks never falsely mark paid; authorized refund flow and daily totals verified; tips reconcile.
**Dependencies:** Phase 07, real merchant sandbox/test credentials, explicit approval for live test charges/refunds if needed.

#### Phase 09 — Digital receipts, delivery and invoices
Deliverables:
- [ ] Private, itemized, immutable paid/part-paid/refund receipts; PDF downloads and print layouts, thermal printer integration, receipt references and reprints; do not expose private tokens or personal data.
- [ ] Email, SMS and WhatsApp receipt delivery via configured providers, explicit opt-in, template approval, delivery statuses, bounded retries, consent and redacted failure logs.
- [ ] Corporate invoicing, tax fields and accounting export; verify applicable KRA eTIMS obligations and implement required integration or documented approved operating workflow before tax-invoice claims.
**Acceptance gate:** Each verified settlement produces correct receipt; printed and PDF values match payments and tips; real test email/SMS/WhatsApp messages delivered with approved templates; retry/reprint does not create duplicate payment or tax invoice; compliance scope reviewed by responsible owner.
**Dependencies:** Phase 08; verified sender, SMS and WhatsApp accounts/templates; tax and printer requirements confirmed.

### Release C — Complete restaurant management

#### Phase 10 — Customer loyalty, service and support
Deliverables:
- [ ] Order history, favourites, one-click reorder with current availability/pricing, loyalty points and auditable tiers/rewards, vouchers/gift cards, referral and birthday rewards with opt-in.
- [ ] Verified-order food/service review and tip feedback, review moderation, complaint workflow, customer support inbox/chat, service recovery and status notifications.
- [ ] Personalization with consent and preference controls; account data export/deletion request workflow and configurable retention.
**Acceptance gate:** Verified payments create a single loyalty award; redemption/refund reverses correctly; promotions/gift cards cannot be double-spent; only eligible customers submit reviews; customer/resolution history and alerts work within tenant boundaries.
**Dependencies:** Phase 09.

#### Phase 11 — Reservations, events and takeaway/delivery
Deliverables:
- [ ] Live reservation calendar, table choice/availability, conflict-safe seating, deposits, reminders, waiting list, no-shows, cancellation and rescheduling.
- [ ] Event/catering packages, capacity, quote, invoice and deposit approval workflows; separate event and regular dining allocations.
- [ ] Takeaway times and pickup verification; delivery zones/fees, rider permission role and dispatch, route/location tracking with consent, ETA, delivery confirmation and performance.
**Acceptance gate:** Concurrent booking avoids double allocation; authorized deposit/refund and reminder tested; event booking and quote/invoice reconcile; takeaway and delivery test orders complete end-to-end and customer location data is restricted.
**Dependencies:** Phase 10; location and routing services if used.

#### Phase 12 — Inventory, suppliers and costing
Deliverables:
- [ ] Ingredient units/conversions, measurements, recipes and yields, inventory by branch/location, count/adjustment ledger, stock transfers, batch/expiry and waste.
- [ ] Suppliers, purchase orders, goods receipts, cost capture, approvals and receiving; low-stock alerts/reorder points with availability integration.
- [ ] Atomic and idempotent ingredient consumption at defined kitchen state, reversals and reconciliation; no negative stock unless policy permits explicit audited override.
- [ ] Cost-of-goods-sold, dish margins, valuation approach, purchase/consumption and waste reporting.
**Acceptance gate:** Receive, transfer, count and consume stock from a recipe order; cancellation/retry does not deduct twice; stock-out correctly affects availability; valuation/cost calculations agree with fixtures; branch scoping and supervisor/manager approvals verified.
**Dependencies:** Phase 11; restaurant recipes, units, supplier and cost assumptions.

#### Phase 13 — Analytics, financial and operational reporting
Deliverables:
- [ ] Manager/supervisor dashboards with real financial/operational data and filters: sales, taxes, payment reconciliation, refunds, margins, expenses, tips, menu popularity, peak hours, branch comparisons.
- [ ] Staff, kitchen, reservation, occupancy, delivery, waste, inventory and customer retention metrics; transparent definitions and timezone.
- [ ] Forecasting with stated limitations, CSV/Excel/PDF exports, scheduled reports, row-level authorization, privacy and export auditing.
**Acceptance gate:** Dashboard totals reconcile to payment/order/stock ledgers for fixtures and authorized staging sample records; branch isolation, time boundaries, refunds and exports tested; no fabricated metrics labelled as live.
**Dependencies:** Phase 12.

### Release D — SaaS commercialization and production readiness

#### Phase 14 — Tenant onboarding, SaaS subscriptions and platform admin
Deliverables:
- [ ] Public acquisition website, tenant/restaurant onboarding and verification, branding/domain settings, locations, staff invitations, merchant/provider configuration and guided first QR.
- [ ] Plans, features/entitlements, trials, subscriptions, invoices and renewal/cancellation; explicit SaaS billing separate from restaurant customer settlement.
- [ ] Restricted platform admin dashboard, tenant lifecycle, usage, service health, support access with reason/expiry/audit, suspension/reactivation and data exports. No universal tenant-data access by default.
- [ ] Tenant-specific branding and domain mapping, ability to onboard independently, tenant-scoped provisioning, limits, backup/restore and data deletion lifecycle.
**Acceptance gate:** Two separate restaurants onboard with distinct branding, data, staff and payment configuration; entitlements enforced server-side, subscriptions verified, suspension/reactivation does not corrupt order history; platform admins cannot silently read private tenant data.
**Dependencies:** Phase 13; agreed plan prices, merchant accounts and domain/business settings.

#### Phase 15 — Premium UI, accessibility and cross-device verification
Deliverables:
- [ ] Systematic mobile/tablet/desktop design audit of all customer/staff/manager/platform routes; consistent navigation, notifications, empty/loading/error states, real accessible controls and motion preferences.
- [ ] PWA installation, offline/retry behavior, image performance, browser compatibility; complete English/Kiswahili localization, test long labels and keyboard/screen-reader workflows.
- [ ] Capture genuine screenshots of live staging using fictional data only; replace illustrative README gallery or label any remaining mockups; update product/user documentation.
**Acceptance gate:** Every role and workflow works from supported mobile and desktop browsers, accessibility checks completed and issues resolved, no blank/overflowing or inert critical UI; real screenshots of staging and regression results saved.
**Dependencies:** Phase 14; working browser/device test access.

#### Phase 16 — Production assurance, rollout and pilot
Deliverables:
- [ ] End-to-end test matrix for all roles and all flows, cross-tenant penetration/permission tests, concurrency/load tests, failure/recovery and performance benchmarks with agreed budgets.
- [ ] Independent review of security, privacy, consent/retention, accounting/tax and payment operations; fix critical/high defects and document residual risks.
- [ ] Production Worker/D1/R2/realtime resources, deployment configuration, DNS/HTTPS, backups/restore, rollback drills, monitoring/alerting and on-call procedures; use a staged rollout with explicit authorization.
- [ ] Actual provider configuration reviewed; complete approved production smoke tests and redacted transaction evidence before enabling payments/delivery.
- [ ] Pilot at a consenting restaurant; train managers, supervisors, waiters and kitchen staff; print QR cards, verify devices, run real dining scenarios and collect sign-off.
- [ ] Publish operational runbooks, customer privacy/terms, onboarding/support documentation, known limitations and post-launch incident procedure.
**Acceptance gate:** All earlier phases PASSED, full production acceptance matrix passes with evidence, authorized pilot sign-off, working backup/restore and monitoring/rollback demonstrated, live provider and compliance checks confirmed. Only then declare production/commercial readiness.
**Dependencies:** Phases 01–15, authorized production accounts, business details, responsible owner and pilot restaurant.

## 5. Release gating

| Release | Scope | Required phases | Permitted outcome |
|---|---|---|---|
| A | Foundations | 01–03 | Isolated staging website and verified account/catalog foundation |
| B | Dining operations | 04–09 | Staging-tested end-to-end restaurant service, payments and receipts |
| C | Restaurant management | 10–13 | Staging-tested loyalty, reservations, delivery, inventory and management |
| D | Commercial SaaS | 14–16 | Production rollout only upon explicit approval and pilot sign-off |

The products of earlier releases may be shown as labelled staging demonstrations, not claimed as commercially ready. Do not move to the next release until its preceding phase gates are met. No live, unapproved merchant or customer activity.

## 6. Next action

Start **Phase 01 only**. Inspect the existing baseline, confirm authorized Cloudflare access and provision isolated staging resources. Current wrangler configuration uses an all-zero D1 placeholder; do not deploy against that ID. No phase is currently formally PASSED under this roadmap.
