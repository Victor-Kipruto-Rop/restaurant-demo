# Ember & Table — Digital restaurant operations
A premium fictional restaurant platform for Kenya. All customer, table and venue data seeded in D1 is sample data.


## Implementation roadmap

The [full phased implementation plan](docs/IMPLEMENTATION_PLAN.md) is the canonical roadmap. Track completion, blockers and acceptance evidence in [PHASE_STATUS.md](docs/PHASE_STATUS.md). Only full acceptance unlocks the next phase; the owner has authorized Phase 03 implementation while Phase 01/02 mandatory acceptance stays blocked. See the [Phase 02 acceptance checkpoint](docs/PHASE_02_ACCEPTANCE.md) and [Phase 03 implementation evidence](docs/PHASE_03_ACCEPTANCE.md). Phase 03 passed local implementation checks and deployed the verified application release to all three staging Workers. All three migration ledgers contain 0012 and all 48 dish photo references and translations are active. 150 live HTTP checks passed. Independent authenticated acceptance, automated live-browser execution and earlier mandatory external gates remain open; Phase 04 is not authorized.

## Screen demos

### Live staging screenshots

Captured on 27 December 2026 from the deployed isolated staging Workers, not generated mockups. The screenshots contain fictional restaurant data only. The menu cart was previewed without placing an order, and the authenticated dashboard screenshots were captured before removal of the temporary synthetic identities.

#### Restaurant homepage
![Actual Ember & Table staging homepage](docs/screens/staging-home.jpg)

#### Customer menu and cart
![Actual Ember & Table staging menu and cart with a selected dish](docs/screens/staging-menu-cart.jpg)

#### Unified authentication
![Actual Ember & Table staging sign-in with customer and staff entry points](docs/screens/staging-authentication.jpg)

Email and Google are shown disabled when provider credentials are absent. Temporary email delivery was tested separately and the key was revoked.

#### Harvest Table workspace
![Actual authenticated Harvest Table restaurant operations dashboard](docs/screens/staging-harvest-dashboard.jpg)

#### Isolated platform administration
![Actual authenticated control plane with both restaurant readiness checks marked ready](docs/screens/staging-platform-control.jpg)

The control plane checks the public identity and readiness endpoints through exact service bindings; it does not access restaurant business databases. See the [staging acceptance record](docs/PHASE_02_TENANCY.md#staging-closeout--27-december-2026).

### Phase 03 live staging screenshots

Captured on 28 December 2026 after confirming the exact deployed release and activating all 43 new illustrative dish photos. These are actual 1348 × 926 browser screenshots of the staging release, separate from the local mobile/manager evidence below.

#### Ember & Table live homepage
![Phase 03 live Ember & Table homepage](docs/screens/phase03-live-ember-home.jpg)

#### Harvest Table live catalog
![Phase 03 live Harvest Table catalog with distinct illustrative photos](docs/screens/phase03-live-harvest-menu.jpg)

### Phase 03 local verification screenshots

Captured on 28 December 2026 from the locally built application running against isolated Miniflare D1/R2 fixtures in Chromium. These are real browser captures, not live staging evidence. All data and images are fictional/illustrative.

#### Desktop and mobile homepage
![Phase 03 local desktop homepage](docs/screens/phase03-local-home-desktop-readme.jpg)

![Phase 03 local mobile homepage](docs/screens/phase03-local-home-mobile-readme.jpg)

#### Mobile configurable order cart
![Two different serving sizes of the same dish at server-owned prices](docs/screens/phase03-local-configured-cart-mobile-readme.jpg)

#### Manager catalog and photo editing
![Manager catalog with individual illustrative dish photos](docs/screens/phase03-local-manager-catalog-desktop-readme.jpg)

![Manager editor with a locally uploaded illustrative photo and metadata fields](docs/screens/phase03-local-manager-editor-desktop-readme.jpg)

### Illustrative screen previews

These **illustrative screen previews** use the application's cream-and-green visual theme and fictional sample data. They are UI illustrations, not captured browser screenshots or evidence of a live deployment.

### Unified sign-in and registration
![Illustrative preview of the shared authentication page](docs/screens/authentication.jpg)

### QR table menu and customer ordering
![Illustrative preview of the table menu and selected quantities](docs/screens/table-ordering.jpg)

### Waiter and supervisor order queue
![Illustrative preview of table tickets and service actions](docs/screens/waiter-queue.jpg)

### Manager dashboard
![Illustrative preview of restaurant operations and sales metrics](docs/screens/manager-dashboard.jpg)

### Payment, receipt and feedback
![Illustrative preview of checkout and digital receipt](docs/screens/payment-receipt.jpg)

## Expanded digital menu

48 menu items across breakfast, starters, Kenyan favourites, mains, fresh & light, sides, desserts and drinks. The catalog is shared by QR dine-in and takeaway/delivery ordering, with searchable categories, dietary information, KES prices and manager-controlled availability. Phase 03 adds distinct illustrative photos for all 48 sample dishes, English/Kiswahili descriptions, configurable variants, portions, add-ons and combos, branch pricing, Nairobi-time availability, private R2 catalog media and server-side price/snapshot validation. Migration 0012 is additive; existing edited recipes, custom photos, prices and historical order lines are preserved. See the [media and content provenance](docs/PHASE_03_MEDIA.md). All imagery remains illustrative unless confirmed as a real restaurant-owned photo.

## Working flow
1. A manager sets up branches, dining tables and menu items. Each table receives its own random QR token. The manager/supervisor downloads or prints its QR code from **Tables & QR**. Public catalog requests never reveal the tokens.
2. The customer scans the physical QR and opens /table/?qr=... . The verified branch/table is locked. The customer enters party size, optionally names the guests, selects items, quantities and notes, and sends the order.
3. The branch's waiter queue refreshes every 15 seconds. A waiter accepts an unassigned order or the supervisor assigns a waiter. A ticket includes the table, guests, items, quantities and notes. Waiters advance the order through accepted, preparing, ready and served. Supervisors oversee their assigned branch. Managers operate across branches, including staff, menu, payments, reporting and reviews. The configured owner login is the initial manager bootstrap.
4. The customer's order updates every five seconds. Dine-in payment is locked until served. The customer selects a tip and chooses M-Pesa STK Push, hosted card checkout or cash collection. Cash is only marked paid after staff confirm the actual exact amount collected. The server verifies online provider transaction status before marking paid. A successful payment closes the dine-in order and generates a private itemized digital receipt.
5. The customer can view or print their receipt, opt into delivery to SMS, WhatsApp or email, and leave separate food and service ratings with feedback. Customer accounts provide cross-device order history and loyalty redemption on the main /order/ portal. Staff actions are audited and access is branch- and role-scoped.

## Run & verify
Node 24. Python 3 is used by the isolated Worker tests to split SQL statements safely.
```sh
npm ci
npm run typecheck
npm run test:platform
npm run build:platform
npm run db:local
cp .dev.vars.example .dev.vars
# Configure strong LOCAL test ADMIN_PASSWORD and SESSION_SECRET, at least 32 characters.
npx wrangler dev --config wrangler.development.jsonc --local
```
The integration tests run real Worker handlers against isolated Miniflare D1 databases with simulated provider responses. They never send actual payments or messages.

## Cloudflare staging deployment
Follow the [Phase 01 runbook](docs/PHASE_01_RUNBOOK.md) for complete environment setup, restricted staging D1/R2, CI, resource checks, secrets, backup and rollback procedures. The root Wrangler config is local development only. The staging config is generated from the actual staging resource variables; production is a non-deployable template. No live payment or receipt delivery during Phase 01.

## Payment integrations
- **PayHero M-Pesa**: configure secret PAYHERO_TOKEN as the Basic token without the Basic prefix; add PAYHERO_CHANNEL_ID and PUBLIC_ORIGIN variables; set PAYMENTS_ENABLED=true only after authorized merchant testing. STK prompts are initiated only for explicit customer consent. A provider callback triggers an authoritative transaction-status verification. Duplicate attempts are blocked; ambiguous requests stay in review.
- **Card**: Paystack hosted card checkout, Kenya shillings. Set PAYSTACK_SECRET as a secret, PUBLIC_ORIGIN, CARD_PAYMENTS_ENABLED=true, and configure Paystack's webhook to PUBLIC_ORIGIN/api/paystack/webhook. Card details are entered on Paystack, not stored or collected here. Test merchant configuration before live launch.
- **Cash**: no external provider. Staff must confirm the exact full amount received. An auditable cash receipt is generated just like electronic payments.
- Scheduled reconciliation checks queued online payments every five minutes. A failed attempt may be retried only after the provider confirms failure. Uncertain payment attempts need staff review. Refunds must still be performed in the merchant dashboard and reconciled by the operator; this platform does not originate refunds.

## Receipt delivery integrations
Enable RECEIPT_DELIVERY_ENABLED only when the actual merchant providers and recipient consent are configured. The receipt remains viewable/printable even if a delivery provider is unavailable.
- Email: RESEND_API_KEY secret and verified RECEIPT_FROM_EMAIL sender.
- SMS: AT_API_KEY secret, AT_USERNAME, optional approved AT_SENDER, AT_SANDBOX=true for sandbox testing.
- WhatsApp: WA_ACCESS_TOKEN secret, WA_PHONE_ID, WA_GRAPH_VERSION (supported Meta API version), WA_TEMPLATE and WA_TEMPLATE_LANGUAGE. Approve a utility receipt template with three body text variables: receipt number, amount, private receipt URL. The receiver explicitly opts in at checkout.
The outbox sends a private link after verified payment, records provider acceptance, and marks ambiguous deliveries for staff review instead of repeatedly sending messages. Provider acceptance is not a guarantee of handset delivery. Real provider credentials and approved merchant accounts/templates are not included.

## Production readiness
The app includes verified customer accounts (email, phone or Google with MFA), branch-scoped staff, secure order tokens, data-backed dashboards, QR/table operations, rewards, promos, review moderation and reservation table allocation. External merchant integrations require real credentials and an authorized live staging test. The printable receipt is a payment receipt, not a KRA eTIMS tax invoice. Before handling actual customers, supply real business information, privacy and retention policy, account recovery, operational support, and any required tax-invoicing integration. Sample images are for the demonstration; replace them with owned photos.

## Sample photography
Original sample photos from Unsplash: steak, restaurant interior, salad, cappuccino, chocolate cake and burger. 

## Unified authentication and MFA
The shared /auth/ page has customer **Sign in** and **Create account** tabs and a staff sign-in selector. Staff accounts are provisioned by a manager; customer registrations do not create staff identities. All authenticated sessions require TOTP MFA; the older login and registration endpoints are disabled. Customers with existing guest orders may continue using their private tracking links.

- Login: email address or Kenyan mobile number with a minimum 12-character password. First use of each contact requires verification via a six-digit, ten-minute OTP; codes are hashed, attempt-limited, and rate-limited per contact. Resend becomes available after 60 seconds, replaces the previous code, and never reveals the code to the client.
- MFA: enroll a standards-compatible authenticator with a QR or setup key, verify the six-digit code, and save eight single-use recovery codes. Authenticator secrets are encrypted using SESSION_SECRET; protect this secret and back it up securely. Rotating it without a migration makes existing MFA secrets unusable. Staff sessions expire after eight hours maximum or 30 minutes idle; customer sessions expire after 30 days maximum or 24 hours idle. Account security lists active devices, recent security activity and unused recovery codes. Users can revoke individual sessions or all other devices using a fresh authenticator code, and sign out the current device immediately.
- Google: provision OAuth web application credentials with redirect URI `https://<worker-origin>/api/auth/google/callback`. Set AUTH_GOOGLE_ENABLED=true, GOOGLE_CLIENT_ID, encrypted GOOGLE_CLIENT_SECRET and PUBLIC_ORIGIN. The callback origin must match exactly. Google ID tokens are verified server-side (signature, issuer, audience, expiration, nonce, verified email). The authorization flow uses state and PKCE. Existing accounts must link Google explicitly in Account security using a fresh authenticator code and matching verified email; staff Google accounts must be linked before Google sign-in. Google sign-in still requires Ember MFA.
- Manager bootstrap: set MANAGER_BOOTSTRAP_EMAIL plus ADMIN_PASSWORD and SESSION_SECRET as encrypted Worker configuration, and configure the email provider. The manager signs in using the bootstrap email and password, verifies the email and enrolls MFA. The old username-only owner login is disabled.
- Staff provisioning: provide an email or phone, an initial strong password, role, and branch when applicable. Only the owner can provision or modify managers. Role/contact changes revoke staff sessions and pending challenges; account and identity provisioning is atomic. Staff verify their own contact and enroll MFA. Managers do not receive staff recovery codes.
- Verification providers: configure AUTH_EMAIL_ENABLED=true, a dedicated sending-only RESEND_API_KEY and AUTH_EMAIL_FROM on a verified email sender/domain. Email verification is independent of the receipt sender. Google and email are the initial staging priority. SMS remains explicitly disabled using AUTH_SMS_ENABLED=false until separate authorized credentials are available. Providers fail closed if the required settings are absent. Never store real secrets in GitHub. Local tests use isolated mock providers only.
- Account security: verified contact changes, Google linkage, authenticated password changes, recovery code regeneration and password recovery require a fresh authenticator code or the designated recovery flow. Password resets verify an existing contact and MFA/recovery code and revoke old sessions. No SMS or OTP-only path bypasses MFA. Bootstrap owner password changes are managed via Worker secrets. Lost contact plus lost authenticator and all recovery codes requires operator-assisted identity verification; no automatic bypass.
- Legacy sessions were revoked by migration 0007. Migration 0009 adds session management IDs, device labels, timestamps and redacted security activity, preserving existing verified sessions and keeping the prior absolute expiry. Existing fictional username-only test accounts have no verified identifier; they must be reprovisioned rather than silently linked. On actual production data, plan a verified account migration before applying.
