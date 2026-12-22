# Ember & Table — Restaurant Website Demo

A reusable restaurant website concept for potential clients in Kenya. Ember & Table is a fictional brand; its menu, prices, location description, and hours are sample content.

## Run locally

Requires Node.js 20.9+ (use the current supported LTS).

```bash
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm run typecheck
npm run build
npm start
```

## Features

- Responsive landing page, menu category filters, order drawer with quantity controls and KES totals.
- Booking request form with required fields, time and date validation.
- WhatsApp order and reservation deep links when a real business number is configured.
- In demo mode, requests are prepared/copied without sending anything or claiming a reservation was confirmed.
- Restaurant story, sample gallery photography and a map link to Eldoret (not a real restaurant pin).

## Customize

Edit `app/data.ts` to change restaurant branding, dishes, pricing and photographs. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_RESTAURANT_WHATSAPP` to the real restaurant's public international phone number, without + or spaces. Replace the generic location, hours and all sample information before client launch. Rebuild after changing environment variables.

The original landing page remains a sample marketing website. The new operational platform is at /order and /admin and requires the Worker and D1 database described below.

## Photography

Sample images from Unsplash (free photo pages or image search); replace with restaurant-owned food and interior photos for commercial deployment.

- [Grilled meat](https://unsplash.com/photos/grilled-meat-on-black-plate-8609vQD3OCA)
- [Restaurant interior search](https://unsplash.com/s/photos/restaurant-ambience)
- [Salad](https://unsplash.com/photos/InxkF7cm9cU)
- [Cappuccino](https://unsplash.com/photos/a-cappuccino-on-a-saucer-on-a-wooden-table-ZipA5UCv9as)
- [Chocolate cake](https://unsplash.com/photos/a-slice-of-chocolate-cake-with-whipped-cream-and-cherry-6iNHI8joSH0)
- [Burger and fries](https://unsplash.com/photos/burger-with-lettuce-and-fries-PxJ9zkM2wdA)

## Restaurant platform (staging)

The upgraded site serves its static Next.js export and same-origin API from one Cloudflare Worker. The D1 database is seeded with fictional branches and food items. Staff sign in at /admin; customers use /order.

### Local testing

```sh
npm ci
npm run typecheck
npm run build:platform
npm run db:local
cp .dev.vars.example .dev.vars
# Set a strong test ADMIN_PASSWORD and SESSION_SECRET (32+ chars).
npx wrangler dev --local
# In a separate terminal, using your local test password:
TEST_ADMIN_PASSWORD=your-local-test-password node tests/smoke.mjs
```

Do not use real customer information in the staging database.

### Cloudflare deployment

1. Create a **separate** D1 database named restaurant-platform-staging. Replace the all-zero placeholder database_id in wrangler.jsonc with the actual D1 identifier.
2. Apply the migration: `npx wrangler d1 migrations apply restaurant-platform-staging --remote`.
3. Configure encrypted Worker secrets using Cloudflare dashboard or `npx wrangler secret put ADMIN_PASSWORD` and `npx wrangler secret put SESSION_SECRET`. Use a strong unique password and randomly generated 32+ character signing secret. Never commit credentials.
4. Create a separate Worker from this branch with build command `npm run build:platform` and deploy command `npx wrangler deploy`. Do not replace the existing restaurant-demo Worker until tested.
5. Verify /order, /admin and /api/health. Confirm menu editing, test customer orders, status transitions, reservations and QR codes.
6. Keep payments disabled while testing the rest of the platform.

### PayHero M-Pesa STK Push

In your authorized PayHero merchant account, obtain the Basic authorization token and M-Pesa payment channel ID. Set PAYHERO_TOKEN as an encrypted Worker secret (token only, without the Basic prefix). Configure PAYHERO_CHANNEL_ID and PUBLIC_ORIGIN (exact HTTPS Worker origin) as variables. Leave PAYMENTS_ENABLED=false until the merchant and test phone owner authorize an end-to-end transaction. Then set it true on staging for the authorized test only.

The server computes totals, requires customer consent, limits duplicate requests, stores the provider reference and verifies the transaction-status endpoint before recording a successful payment. A private random callback URL triggers verification without trusting callback payloads. Uncertain payments are held for manual review rather than automatically resubmitting. The current flow deliberately allows only one STK attempt per order. No live payment is required for the local smoke test.

Before production, verify actual PayHero request and response fields/credentials with a merchant-authorized low-value test, add secure multi-user staff identity, refund and failed-payment recovery workflows, monitoring, automated notifications, business-specific privacy/retention policy, verified restaurant settings and photos. Loyalty points accrue on verified completed orders; redemption and customer login are not implemented. Kiswahili support currently covers navigation and selected labels, not the whole interface. The PWA provides a basic offline fallback, not offline order submission. Reservations use capacity per time slot rather than floor-plan occupancy or table turnover. 
