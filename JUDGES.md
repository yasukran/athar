# Notes for judges

Everything you need to check Athar, in one place.

## 1. See it working

- **Video (main proof, 2:45):** https://athar-uae.vercel.app/demo · file: [apps/web/public/athar-demo.mp4](apps/web/public/athar-demo.mp4)
- **Live site:** https://athar-uae.vercel.app
- **Demo accounts** (password `Password`): `customer@athar-demo.ae`, `farmer@athar-demo.ae`, `official@athar-demo.ae`

A five-minute test: sign in as the customer, open a product, choose a collection slot or delivery, pay with the demo card, then sign in as the farmer and accept the order. Sign in as the official to see the same order counted on the dashboard.

## 2. How it works

```mermaid
flowchart LR
  C[Customer<br/>browser] --> W
  F[Farmer, worker, driver<br/>browser] --> W
  G[Official<br/>browser] --> W
  W[Next.js app on Vercel<br/>server components and server actions] -->|anon key + user session| S
  subgraph S[Supabase]
    A[Auth] --- P[(Postgres<br/>row-level security)]
    P --- FN[Database functions<br/>create_reservation, available_pickup_slots,<br/>request_resource, market_supply_demand]
    ST[Storage<br/>product and resource photos]
  end
  W --> O[OpenStreetMap tiles]
  W --> M[Open-Meteo weather]
  W -.link only.-> GM[Google Maps route]
```

**Data structure (main tables):** `profiles` (role) → `farms` (hours, location, verification status) → `products` and `surplus_listings` → `reservations` and `reservation_items` (pickup slot or delivery address, payment status). Alongside: `farm_members` (owner, worker, driver), `resources` and `resource_requests`, `market_products` and `market_observations` (each row tagged live, recent, historical, estimate or demo), `bulk_requests`, `notifications`.

**An order, step by step:** the browser posts a server action → the action calls `create_reservation` → inside one transaction the function locks the product rows, checks stock, checks the pickup slot against opening hours and slot capacity, writes the order and reduces stock → the farm gets a notification → status changes go through `update_reservation_status`, which only allows the moves each role may make.

## 3. Technical notes

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Supabase (Postgres, Auth, Storage), Leaflet. Hosted on Vercel.
- **Code map:** `apps/web/src/app` pages and server actions · `apps/web/src/components` UI · `apps/web/src/lib` pricing engine, assistant, i18n · `supabase/migrations` schema, security and functions · `tests/db` database tests.
- **Run it:** see "Run the website locally" and "Set up the backend" in the [README](README.md).
- **Tests:** `tests/db/run.sh` runs schema, security and workflow tests on a local Postgres, including 20 simultaneous orders against 30 kg of stock (exactly 10 succeed). `npm run test:unit` in `apps/web` covers the pricing engine and the assistant's parsing.

## 4. What is new, and where to see it

| Idea | Where in the code |
| --- | --- |
| One platform that joins selling, surplus, shared resources, pricing, visits and oversight, built around one region | the whole app; start at `apps/web/src/app` |
| Stock and pickup slots that cannot be double-booked | `supabase/migrations/20261212000003_functions.sql`, `...000009_pickup_slots_hours_price_reports.sql` |
| Fair-price advice that refuses to mix real and simulated prices | `apps/web/src/lib/market.ts`, [docs/MARKET_INTELLIGENCE.md](docs/MARKET_INTELLIGENCE.md) |
| A bilingual assistant that drafts a listing from one sentence, with no paid AI service | `apps/web/src/lib/assistant.ts` |
| A trip planner that folds a visitor's booked pickup into the route | `apps/web/src/components/TripPlanner.tsx` |
| Farm team roles (owner, worker, driver) enforced in the database | `supabase/migrations/20261213000005_farm_team_roles.sql` |

## 5. What is real

| Live | Sample or simulated (labelled in the site) |
| --- | --- |
| Accounts, roles, security rules | Demo farms, their products and orders |
| Listings, stock, reservations, pickup slots, delivery details | Market prices, until farmers report real ones |
| Resource Exchange | Card checkout (locked test card, no provider) |
| Trip planner and Google Maps route links | Distances (straight-line estimates) |
| Dashboard figures, computed from the database | Dashboard is a prototype, not linked to government systems |

Not built: UAE Pass, TAMM and ADAFSA integrations, a real payment provider, road routing, visitor counts.

## 6. People

- **Testing:** two testers and about 40 outreach contacts, see [docs/COMMUNITY_VALIDATION.md](docs/COMMUNITY_VALIDATION.md).
- **Support:** Al Naboodah Group signed a letter of support, see [docs/letter-of-support.pdf](docs/letter-of-support.pdf).
