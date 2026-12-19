# Athar · Notes for judges

> **Start here:** watch the video, then try the live site with a demo account.

<a href="https://athar-uae.vercel.app/demo"><img src="docs/media/video-poster.jpg" alt="Watch the Athar walkthrough video" width="720"></a>

## ▶ Video (main proof of the working MVP)

### https://athar-uae.vercel.app/demo

Every screen in the video is the real site. File in this repository: [apps/web/public/athar-demo.mp4](apps/web/public/athar-demo.mp4)

## 🌐 Live site

### https://athar-uae.vercel.app

## 🔑 Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| **Customer** | `customer@athar-demo.ae` | `Password` |
| **Farmer** | `farmer@athar-demo.ae` | `Password` |
| **Official** | `official@athar-demo.ae` | `Password` |

**Five-minute test**

1. Sign in as the **customer**, open a product, choose a collection slot or delivery, and pay with the test card.
2. Sign in as the **farmer**, accept the order, then open **Assistant** and type: `I have 40 kg of cucumbers at 3 dirhams per kg`.
3. Sign in as the **official** and see the same order counted on the dashboard.

---

## What you will see

| | |
| --- | --- |
| <img src="docs/media/home.jpg" width="420"><br>**Marketplace** · live prices and stock from farms across the seven emirates | <img src="docs/media/assistant-home.jpg" width="420"><br>**Athar Assistant** · one sentence in Arabic or English becomes a ready listing with a price check |
| <img src="docs/media/order.jpg" width="420"><br>**Ordering** · collection slots inside opening hours, or delivery to any emirate | <img src="docs/media/checkout.jpg" width="420"><br>**Card checkout** · simulated, with a locked test card |
| <img src="docs/media/farmer.jpg" width="420"><br>**Farmer portal** · sales, orders, stock and surplus | <img src="docs/media/resources.jpg" width="420"><br>**Resource Exchange** · machinery, irrigation, storage, transport |
| <img src="docs/media/market-intelligence.jpg" width="420"><br>**Market Intelligence** · prices, supply and demand, fair-price advice | <img src="docs/media/plan-a-visit.jpg" width="420"><br>**Plan a visit** · farms and attractions, itinerary, route in Google Maps |
| <img src="docs/media/government.jpg" width="420"><br>**Government dashboard** · verification, supply and surplus by region | <img src="docs/media/farms-map.jpg" width="420"><br>**Farm map** · every farm on Athar |

---

## How it works

```mermaid
flowchart LR
  C[Customer] --> W
  F[Farmer, worker, driver] --> W
  G[Official] --> W
  W[Next.js app on Vercel<br/>pages and server actions] -->|user session| S
  subgraph S[Supabase]
    A[Auth] --- P[(Postgres<br/>row-level security)]
    P --- FN[Database functions<br/>create_reservation · available_pickup_slots<br/>request_resource · market_supply_demand]
    ST[Storage<br/>product and resource photos]
  end
  W --> O[Map tiles]
  W --> M[Open-Meteo weather]
  W -.link.-> GM[Google Maps route]
```

**Main tables:** `profiles` (role) → `farms` (hours, location, verification) → `products`, `surplus_listings` → `reservations`, `reservation_items`. Alongside: `farm_members`, `resources`, `resource_requests`, `market_products`, `market_observations`, `bulk_requests`, `notifications`.

**An order, step by step**

1. The browser posts a server action.
2. The action calls `create_reservation`.
3. In one transaction the function locks the product rows, checks stock, checks the pickup slot against opening hours and capacity, writes the order and reduces stock.
4. The farm gets a notification.
5. Status changes go through `update_reservation_status`, which only allows the moves each role may make.

## Technical notes

| | |
| --- | --- |
| **Stack** | Next.js 16, React 19, TypeScript, Tailwind 4, Supabase (Postgres, Auth, Storage), Leaflet, Vercel |
| **Pages and actions** | `apps/web/src/app` |
| **Components** | `apps/web/src/components` |
| **Pricing engine, assistant, languages** | `apps/web/src/lib` |
| **Schema, security, functions** | `supabase/migrations` |
| **Tests** | `tests/db` and `apps/web/tests` |
| **Run it** | see "Run the website locally" in the [README](README.md) |

**Tests:** `tests/db/run.sh` covers schema, security and workflows on a local Postgres, including 20 simultaneous orders against 30 kg of stock (exactly 10 succeed). `npm run test:unit` covers the pricing engine and the assistant.

## What is new, and where to see it

| Idea | Where in the code |
| --- | --- |
| **One platform** joining selling, surplus, shared resources, pricing, an assistant, visits and oversight, built around one region | `apps/web/src/app` |
| **An assistant that does the work**: a farmer writes one sentence, in Arabic or English, and gets a ready listing with a price check. It runs on language rules inside the app, so it needs no paid AI service | `apps/web/src/lib/assistant.ts` |
| **Stock and pickup slots that cannot be double-booked** | `supabase/migrations/20261212000003_functions.sql`, `…000009_pickup_slots_hours_price_reports.sql` |
| **Fair-price advice** that never mixes real and simulated prices | `apps/web/src/lib/market.ts`, [docs/MARKET_INTELLIGENCE.md](docs/MARKET_INTELLIGENCE.md) |
| **A trip planner** that folds a booked pickup into the route | `apps/web/src/components/TripPlanner.tsx` |
| **Farm team roles** (owner, worker, driver) enforced in the database | `supabase/migrations/20261213000005_farm_team_roles.sql` |

## What is real

| ✅ Live and working | 🧪 Sample or simulated |
| --- | --- |
| Accounts, roles, security rules | Farms marked Demo, with their products and orders |
| Listings, stock, reservations, pickup slots, delivery details | Market prices, until farmers report real ones |
| Resource Exchange | Card checkout (locked test card, no payment provider) |
| Assistant, trip planner, Google Maps route links | Trip distances (approximate) |
| Dashboard figures, computed from the database | Dashboard is not linked to government systems |

**Not built yet:** UAE Pass, TAMM and ADAFSA integrations, a real payment provider, road routing, visitor counts.

## People

- **Testing:** three testers and about 40 outreach contacts → [docs/COMMUNITY_VALIDATION.md](docs/COMMUNITY_VALIDATION.md)
- **Support:** Al Naboodah Group signed a letter of support → [docs/letter-of-support.pdf](docs/letter-of-support.pdf)
