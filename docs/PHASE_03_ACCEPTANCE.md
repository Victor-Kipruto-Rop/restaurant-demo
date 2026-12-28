# Phase 03 — Website and catalog implementation checkpoint

**Status: local implementation/verification complete; staging schema migration applied; asset activation and release deployment pending.** Roadmap revision 1.5 authorizes Phase 03 implementation only. Phase 01 and Phase 02 remain BLOCKED, and Phase 03 is not PASSED. No Phase 04 or production release until all mandatory gates pass.

## Implementation

- [x] Additive migration 0012, retaining the existing 48 menu items, custom pricing, recipe edits, photos and existing order names/quantities/prices.
- [x] Tenant-specific branding, business details, landing, menu, story, branch, reservation and contact navigation.
- [x] Individual labeled illustrative images and English/Kiswahili descriptions for all 48 original demo dishes; generated image provenance recorded.
- [x] Private tenant-local R2 photo upload and scoped serving, structural JPEG/PNG/WebP header validation, byte and pixel bounds, explicit image source and role access checks.
- [x] Manager catalog creation/editing/archival, photo library, recommendations, bilingual descriptions, ingredients and allergen metadata, variants, portions, add-ons, combos, branch pricing and Nairobi-time weekly availability, including overnight intervals.
- [x] Customer and QR menu search, filter, configured cart lines, current branch price/availability, accurate price display and server-owned modifier totals with immutable order snapshots.
- [x] Optimistic catalog revisions and D1 transaction guard reject stale/out-of-schedule ordering.
- [x] Responsive mobile correction: constrain the QR grid and horizontally scroll the category row; actual 390-pixel viewport width now checked.

## Verified evidence — 28 December 2026

Fresh isolated local D1 and R2 fixtures, no production writes, actual provider calls or payments.

- TypeScript and production-format static build passed, with external Next.js telemetry explicitly disabled.
- 61 Phase 03 catalog HTTP assertions: authorization, cross-tenant media separation, 48 distinct image references/translations, price tampering, multiple configurations, sold-out and schedule controls, stale revisions, invalid choices, immutable history, JPEG/PNG/WebP uploads, unsupported/mismatched/oversized formats, archive/create and branding.
- Full platform regression passed: 89 auth, 43 email-sandbox, 37 runtime, 68 dining, 72 tenancy, 58 access-hardening HTTP assertions; simulated payment and email-template checks also passed.
- Phase 01 suite: isolated infrastructure, twelve fresh/upgrade migrations, preservation of custom price/recipe/image/historical order, SQLite backup/restore equality, encrypted backup crypto, mocked scheduled backup and alert verification.
- Native local HTTP smoke and static asset checks: readiness, route and image serving, protected-page security headers and eight client bundles.
- Actual local Chromium desktop (1440px) and emulated touch mobile (390px): homepage, catalog, search/dietary filter, language switching, configured cart, branch switching, QR and manager create/upload/update/archive. Mobile grid overflow found during verification and corrected; no forced clicks. Earlier authentication and Phase 02 browser regression suites also passed locally, with simulated email delivery and no physical authenticator.
- Five reviewed authentic local browser screenshot exports are included in the README; they are not live staging screenshots.

## Staging database verification — 28 December 2026

- [x] Recorded pre-migration D1 Time Travel recovery bookmarks for each of the three isolated staging databases (private operational records; free-tier recovery window).
- [x] Applied all 119 SQL statements in two verified transactional batches on each database. Recorded migration 0012 after positive verification, for twelve ledger entries each. All retain 48 dishes, 48 bilingual translations, six seeded options and eight catalog triggers. The two restaurant databases retain one historical order each, with no price/snapshot mismatch, and their distinct steak pricing (KES 1,450 and KES 2,100). Control had no orders.
- [x] Readiness returned healthy for all three after migration, on previous release `b4f9ff62a57f759ec5f907727517f47eff712943`.
- [x] Deployment network preflight timed out reaching the Cloudflare API. The dashboard has no connected Git build for the inspected Worker; no GitHub push workflow run was reported for the Phase 03 feature commit. No deployment credentials were created, and no provider secrets, live user accounts, production resources or paid services were changed.
- [x] Compatibility remediation: the old build does not contain the 43 added image files. Reversed only the 43 new default photo references (guarded by exact original dish ID/name/description and new illustrative image path) on each of the three databases, retaining every other schema/data change. Confirmed twelve migrations, 48 dishes/translations, six options, eight triggers and five original photos per database. Both restaurant menus render all 48 dishes, five original photos and 43 intended placeholders, with zero observed broken images.
- [ ] Deploy the verified application commit `1cc21ad9bde813da878586be5e6e37767193ee2f` using scoped staging credentials from an authorized environment with Cloudflare API access. After confirming the deployed assets, apply the exact 43 idempotent, guarded image activation statements in [phase03-staging-photo-activation.sql](phase03-staging-photo-activation.sql) to each staging database, then run the live read-only smoke checks. Do not rerun migration 0012 or change user-supplied images.

## Remaining acceptance

- [ ] Deploy the exact verified feature release to three staging Workers with short-lived individually scoped tokens; activate the 43 deferred image references; verify release, readiness, public catalog and protected routes with the live read-only smoke script; revoke the tokens. Migration 0012 is already recorded. Owner authorized the staging-only sequence conditional on local verification.
- [ ] Verify manager and customer acceptance on live staging using authorized accounts; physical-device coverage where required. Native CI/CD acceptance remains pending, not equivalent to local browser testing.
- [ ] Earlier mandatory external gates: real Google OAuth, genuinely free live SMS (disabled), independent staff invitation and operator-assisted recovery, physical-device passkey, owner-controlled MFA key rotation, and native CI/CD evidence. Existing mandatory Phase 01 gates remain required.

Demo content is illustrative and ingredient/allergen text must be verified by a real restaurant operator before publication. Upload validation is structural, not a complete raster decoder or malware scan. Archival unpublishes dishes rather than deleting history. No paid services or public-demo/production changes.
