# Phase 01 — infrastructure and delivery runbook

## Audit and scope

Existing feature branch has Next static export, API Worker, eight D1 migrations and isolated test suite. Old single Wrangler config had a zero D1 ID, no isolated media storage, a liveness-only health route, no CI workflow, stale smoke script using a retired login route, and no tested recovery procedure. GitHub feature branch and existing public restaurant-demo Worker remain separate. There is no authorized Cloudflare token in the workspace. No changes to the existing public Worker or production data have been performed.

## Environment contract

| Environment | Worker | D1 | R2 media | Deployment |
|---|---|---|---|---|
| Development | restaurant-platform-development (local only) | restaurant-platform-development (local) | restaurant-platform-development-media (local) | wrangler dev --config wrangler.development.jsonc --local |
| Staging | restaurant-platform-staging | restaurant-platform-staging | restaurant-platform-staging-media (private) | guarded script |
| Production | restaurant-platform-production | restaurant-platform-production | restaurant-platform-production-media (private) | template only; Phase 16 approval required |

Never deploy the zero local ID or the production template. Never connect the staging job to the existing restaurant-demo Worker. Make a separate private restaurant-platform-staging-backups bucket for encrypted exports; disable public URLs/access on both R2 buckets and confirm a suitable retention policy. Use only fictional data for staging. If R2 activation requires a payment method or paid plan, stop for account owner approval.

## Staging resource setup (authorized account)

Historical GitHub Actions configuration below; revision 1.1 native delivery instructions at the end supersede the CI/schedule configuration in steps 2, 5 and 6.
1. Cloudflare dashboard: create D1 `restaurant-platform-staging` and capture database ID. Create private R2 media and backup buckets named above (keep public access disabled). Confirm ownership and separate resource IDs.
2. Create new Worker `restaurant-platform-staging`, not the existing restaurant-demo. Confirm the actual workers.dev hostname and set build root to repo root, feature/restaurant-platform branch, Node 24. Build command `npm run build:platform`, deploy command `npm run deploy:staging`. Use GitHub Actions with a scoped account-owned token (Cloudflare native Builds currently accepts user tokens only). Never enable the broad default Builds token. Retain the public demo unchanged.
3. Configure build variables `STAGING_D1_ID`, `STAGING_ORIGIN` (exact https://restaurant-platform-staging.<account-subdomain>.workers.dev), `NEXT_PUBLIC_SITE_ORIGIN` matching the same URL. `RELEASE_SHA` is the commit SHA (falls back to git HEAD). D1/R2 config is generated at build time. The deploy script validates the exact previously verified staging account, D1 ID and origin, then uploads only the existing Worker. Apply and verify D1 migrations independently using authorized D1 Studio (transaction batches including the Wrangler migration ledger) or independently scoped D1 credentials. Capture a pre-migration Time Travel bookmark. Never use the Worker deployment token for direct D1/R2 API calls. Payments, cards and receipt delivery remain disabled.
4. Configure the staging Worker encrypted runtime secrets `ADMIN_PASSWORD` (unique 16+ characters), `SESSION_SECRET` (unique >=32 random characters; securely back up and do not rotate casually), `MANAGER_BOOTSTRAP_EMAIL` (actual authorized owner contact). Do not paste secrets in chat, logs, source control, or GitHub variables. This phase does not send OTPs or configure live payment/receipt providers. Readiness reports unavailable until secrets are configured.
5. For GitHub Actions instead of Cloudflare Git builds, configure GitHub staging environment: repo variable STAGING_DEPLOY_ENABLED=true only once authorized; staging environment vars STAGING_D1_ID, STAGING_ORIGIN, CLOUDFLARE_ACCOUNT_ID; secrets CLOUDFLARE_STAGING_WORKER_TOKEN (account-owned Individual Workers Editor scoped only to restaurant-platform-staging), CLOUDFLARE_STAGING_BACKUP_TOKEN (separate credential for authorized staging D1 export and private R2 backup operations; do not grant broader access without explicit approval), STAGING_BACKUP_KEY (base64 32 random bytes, preserved in secure password manager). Configure appropriate branch rules/environment protections. Workflow first verifies CI and only deploys feature branch when explicit switch enabled. Staging deployment job runs HTTP and browser smoke against exact commit.
6. Scheduled GitHub workflows run on the default branch: the schedule will NOT operate while workflow exists solely on feature branch. Do not merge merely to enable schedule if merge could trigger old public Worker deployment. Configure a safe independent scheduled execution mechanism or separate staging-only repository/workflow with owner approval, verify execution, and link evidence. Cloudflare D1 automatically retains Time Travel history; separately test encrypted exports and restores. CI configuration alone is not evidence of an active scheduled job.

## Readiness, HTTP, browser and monitoring

- /api/livez: Worker process available, no DB access; /api/readyz and /api/health: D1 schema/migration 0001–0008, R2 binding readability, staging config, secrets presence, disabled providers, release SHA. Status 503 on dependency/config failure, no account identifiers/secrets/error strings. /api/catalog must show 48+ items and no QR token.
- Request logs contain environment, route family, method, status, duration; never full URL, query, token, ID, customer details or bodies. Scheduled failures produce structured failure event. Cloudflare Workers observability enabled and invocation logs disabled to avoid raw URLs; verify dashboard logs and metrics.
- Set up authorized status monitor/alert destination for 5-minute readiness probes and 5xx/latency/deployment failures; verify a test incident triggers an actual alert and recovery. Daily workflow smoke is supplemental, not a substitute for continuous monitoring. Confirm billing implications separately before enabling paid monitoring.
- Run `TEST_ORIGIN=<exact staging URL> RELEASE_SHA=<deployed SHA> npm run test:smoke`. All requests are nonmutating and target isolated staging/local only. Browser smoke: install Playwright in isolated CI runner, Chromium and required OS deps; run `TEST_ORIGIN=<exact staging URL> node tests/browser-smoke.mjs` at desktop/mobile widths. Record real results; browser tests must not be called passed unless actually executed.
- Record staging Worker version ID, UTC time, release SHA, migration list, storage access and live browser smoke. Check unauthorized dashboard 401 and invalid QR 404. Record a separate check showing current public demo remains unchanged.

## Backups and recovery

Cloudflare D1 Time Travel is provider-managed point-in-time recovery; capture bookmark immediately before migrations. Use the official docs: https://developers.cloudflare.com/d1/reference/time-travel/
- Automated export: run `npm run backup:staging` only with configured staging vars and authorized account. It exports D1 to private temporary directory, AES-256-GCM encrypts (random IV, authenticated tag), uploads to isolated private backup bucket, verifies an authenticated remote readback against the original export, deletes local files on exit. STAGING_BACKUP_KEY is never committed or printed; retain securely outside the repo.
- Verify encrypted object exists and retention/access restrictions. Download a snapshot into private directory with authorized CLI. `node scripts/decrypt-backup.mjs backup.enc restored.sql` validates authentication before writing private SQL; never upload unencrypted SQL to GitHub or chat.
- Restore drill: provision a separate disposable recovery D1 (never live staging or public/production); validate target name and ID, then import recovered SQL with `wrangler d1 execute <explicit recovery DB> --remote --file restored.sql`, inspect migration count, schema, row counts and integrity/representative data. Record backup object/key version (not secret), restore database and results; securely delete local plaintext after test. Do not overwrite staging without explicit authorization. For Time Travel exercise, capture a bookmark on disposable recovery/test database, insert/modify fictional fixture, perform authorized restoration, validate before/after.
- Worker rollback drill on staging only: deploy two known-good versions with distinguishable release markers, inspect `wrangler deployments list --name restaurant-platform-staging`, roll back to selected prior version in dashboard or `wrangler rollback <VERSION_ID> --name restaurant-platform-staging`, verify release/readiness and redeploy latest. Rollback is Worker code/assets only, not schema rollback; ensure schema remains backward compatible, otherwise forward repair or authorized isolated restore. Document version IDs and health results. See https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/

## Local verification

```sh
npm ci
npm run typecheck
npm run test:platform
npm run test:phase01
npm run build:platform
npm run test:local-http
# With Playwright and Chromium installed, also run:
node tests/local-http.mjs --browser
```
The infrastructure suite uses isolated Miniflare D1/R2; the recovery suite tests real local SQLite eight-migration upgrades and backup restore equality. The authenticated backup crypto suite rejects corrupt ciphertext and wrong keys and restores a SQL fixture without writing plaintext on failure. The native Miniflare HTTP suite uses a fresh isolated D1/R2 and actual static asset routing, serves script bundles, and runs the same non-mutating HTTP smoke contract. These are not Cloudflare deployment/restore tests. Browser checks require a working Chromium. No Phase 02 code is authorized until all Phase 01 gates pass.


## Revision 1.1 — native Cloudflare Builds (owner approved)
- Cloudflare dashboard: existing isolated Worker Settings > Builds > repository Victor-Kipruto-Rop/restaurant-demo; branch feature/restaurant-platform, root /; disable preview builds. Keep builds disabled while credentials and settings are being prepared.
- Root wrangler.jsonc is a **fail-closed staging name marker**, not deployable; identifies the staging Worker to Builds. Development commands explicitly use wrangler.development.jsonc. Only the verified generated config is used for live staging upload.
- Native build command: `npm run ci:cloudflare`. Native deploy command: `npm run deploy:cloudflare`. Node 24, Python 3.12+; existing locked dependencies automatically installed by Builds. Verification requires typecheck, complete API regression, infrastructure and recovery, static build/assets, local HTTP and desktop/mobile browser smoke via tests/local-http.mjs --browser; Chromium download is mandatory. Deploy step demands same exact build ID and Git SHA, then guarded staging upload and live HTTP/browser checks. No tests may be skipped if runner tooling fails.
- Cloudflare injects WORKERS_CI, WORKERS_CI_BRANCH, WORKERS_CI_COMMIT_SHA and WORKERS_CI_BUILD_UUID. Exact staging account/DB/origin are validated and injected by the script. Do not set these identity values to different resources. Runtime secrets remain encrypted on Worker.
- **Credential blocker:** native Builds currently only accepts user tokens; its token picker selected the original demo token which has extensive account/zone permissions. The new-token dialog supplies only a name, no scope selector; user API token policy UI exposes account/zone/user policies, not verified single-Worker scope. Do not save default token selection or enable builds until an acceptable single-Worker credential is available to native Builds. Existing isolated account-owned external deployment token is not supported as a native Builds token according to Cloudflare docs. No existing token modified or broad token created.
- GitHub Actions fallback now manual verification only by default; legacy deploy requires distinct STAGING_LEGACY_DEPLOY_ENABLED=true, intentionally unset. Scheduled jobs cannot run automatically; a staging-only backup/monitoring schedule is still required. A distinct authorized direct deployment executor using the already scoped credential is another possible route but not proven here.
- Official documentation: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/ and https://developers.cloudflare.com/workers/authorization/workers/. Remain within free tier; no paid additions or unapproved R2 overages.
