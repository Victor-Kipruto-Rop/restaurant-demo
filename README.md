# Ember & Table — Digital restaurant operations
A premium fictional restaurant platform for Kenya. All customer, table and venue data seeded in D1 is sample data.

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
npx wrangler dev --local
```
The integration tests run real Worker handlers against isolated Miniflare D1 databases with simulated provider responses. They never send actual payments or messages.

## Cloudflare staging deployment
1. Create a **separate** D1 named restaurant-platform-staging and replace the all-zero placeholder database_id in wrangler.jsonc with its actual identifier. Do not use the existing production Worker database.
2. In Cloudflare Workers & Pages, create a separate Worker connected to the GitHub feature branch. Name it restaurant-platform-staging.
3. Set build command `npm run build:platform` and deploy command `npm run deploy:staging`. The deploy command validates the database configuration, applies migrations, then deploys the static frontend and API Worker. Set Node version 24.
4. Set encrypted secrets ADMIN_PASSWORD (at least 16 characters, unique) and SESSION_SECRET (at least 32 characters). Sign in at /admin/ as username owner and create manager, supervisor and waiter accounts using Staff & roles. Supervisors and waiters must have a branch assigned. Never commit secrets.
5. Verify /api/health, /admin/, /order/, and QR menu access. Keep payments and delivery disabled until staging has been verified. Set PUBLIC_ORIGIN to the actual HTTPS Worker origin and NEXT_PUBLIC_SITE_ORIGIN at build time to the same value. The fictional demo is noindex; enable SEO indexing only for an actual commissioned restaurant.
6. The current existing live restaurant-demo Worker remains untouched.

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
The app includes functional customer accounts (username/password), branch-scoped staff, secure order tokens, data-backed dashboards, QR/table operations, rewards, promos, review moderation and reservation table allocation. External merchant integrations require real credentials and an authorized live staging test. The printable receipt is a payment receipt, not a KRA eTIMS tax invoice. Before handling actual customers, supply real business information, privacy and retention policy, account recovery, operational support, and any required tax-invoicing integration. Sample images are for the demonstration; replace them with owned photos.

## Sample photography
Original sample photos from Unsplash: steak, restaurant interior, salad, cappuccino, chocolate cake and burger. 
