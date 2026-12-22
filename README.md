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

This is a frontend-only demonstration. No backend, database, payments, staff dashboard, real reservation confirmation or order processing are implemented. Restaurant staff must confirm requests independently. Vercel can deploy this Next.js project directly.

## Photography

Sample images from Unsplash (free photo pages or image search); replace with restaurant-owned food and interior photos for commercial deployment.

- [Grilled meat](https://unsplash.com/photos/grilled-meat-on-black-plate-8609vQD3OCA)
- [Restaurant interior search](https://unsplash.com/s/photos/restaurant-ambience)
- [Salad](https://unsplash.com/photos/InxkF7cm9cU)
- [Cappuccino](https://unsplash.com/photos/a-cappuccino-on-a-saucer-on-a-wooden-table-ZipA5UCv9as)
- [Chocolate cake](https://unsplash.com/photos/a-slice-of-chocolate-cake-with-whipped-cream-and-cherry-6iNHI8joSH0)
- [Burger and fries](https://unsplash.com/photos/burger-with-lettuce-and-fries-PxJ9zkM2wdA)

## Cloudflare Pages deployment

Import this repository in Cloudflare Pages with production branch `main`, framework preset `Next.js (Static HTML Export)`, build command `npm run build`, and output directory `out`. Pages injects `CF_PAGES=1` to enable the static export. Set `NODE_VERSION` to `24` in the build environment. Locally, verify the export with `CF_PAGES=1 npm run build` and serve `out/` with a static HTTP server. No Workers, backend, secrets or paid service are required for this demo.
