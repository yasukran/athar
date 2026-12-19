# Athar · أثر

**Connecting Al Dhafra's farms to its community.** A live Arabic and English platform where farms sell produce and surplus directly, share equipment, price fairly, and welcome visitors, with a dashboard for officials.

Tatweer Hackathon 2026 · Edition 2 · Track 2: Community · Team Athar (Hamid Abbas, Ahmed Kamran, Izaan Ali)

## Watch this first

[![Athar walkthrough video](docs/media/video-poster.jpg)](https://athar-uae.vercel.app/demo)

**[Watch the walkthrough video (2:46)](https://athar-uae.vercel.app/demo)** · this is the main proof of the working MVP. Every screen in it is the real site.

| | |
| --- | --- |
| Live site | https://athar-uae.vercel.app |
| Video and feature notes | https://athar-uae.vercel.app/demo |
| Notes for judges | [JUDGES.md](JUDGES.md) |
| Tester feedback | [docs/COMMUNITY_VALIDATION.md](docs/COMMUNITY_VALIDATION.md) |
| Video file in this repo | [apps/web/public/athar-demo.mp4](apps/web/public/athar-demo.mp4) |

Demo accounts (password `Password`, sample data only): `customer@athar-demo.ae`, `farmer@athar-demo.ae`, `official@athar-demo.ae`.

## Supported by Al Naboodah Group

<img src="apps/web/public/partners/al-naboodah.png" alt="Al Naboodah" height="90">

Al Naboodah Group, a UAE family business group whose activities include agriculture, has signed a letter of support for the Athar student initiative. The signed letter is added to this repository as [docs/letter-of-support.pdf](docs/letter-of-support.pdf). The letter is an expression of support; it is not a commercial contract.

## The problem

Farmers in Al Dhafra and Liwa grow more than they can easily sell. Most depend on a few traders, so good produce is sold cheaply or left unsold when a harvest peaks. Equipment and storage are hard to find, fair prices are hard to judge, and visitors mostly come for the big festivals.

## What Athar does

| | Feature | What you can do |
| --- | --- | --- |
| ![](docs/media/marketplace.jpg) | **Marketplace** | Browse verified farms, search and filter produce, see live prices and stock, find surplus at a discount. |
| ![](docs/media/order.jpg) | **Ordering** | Sign in, then pick a collection slot inside the farm's opening hours, or delivery to any emirate. Stock is reserved in one database transaction. |
| ![](docs/media/checkout.jpg) | **Card checkout (demo)** | A simulated checkout with a locked test card. No payment provider is connected and no money moves. |
| ![](docs/media/farmer.jpg) | **Farmer portal** | Sales overview, quick-add stock, orders, surplus, opening hours, and separate access for workers and drivers. |
| ![](docs/media/resources.jpg) | **Resource Exchange** | Farms list and request machinery, irrigation equipment, storage and transport. |
| ![](docs/media/market-intelligence.jpg) | **Market Intelligence** | Price comparison, supply and demand, and a fair-price advisor. Simulated prices are labelled and kept apart from real farmer reports. |
| ![](docs/media/assistant-home.jpg) | **Athar Assistant** | No technical skill needed. A farmer writes one sentence, in Arabic or English, and the assistant prepares the listing, checks the price and answers questions on weather and seasons. The farmer only checks and confirms. |
| ![](docs/media/plan-a-visit.jpg) | **Plan a visit** | Farms plus Al Dhafra attractions, an itinerary with estimated distances, booked pickups built in, and the route opened in Google Maps. |
| ![](docs/media/government.jpg) | **Government dashboard** | Prototype view for officials: farm verification, supply by region, orders and surplus monitoring. |

Also in the site: bulk orders for restaurants, a demand board, volunteering, notifications, light and dark themes, and a full right-to-left Arabic layout.

## Tested with real people

Three people tested the pilot: a fresh produce seller at Al Majaz farmers market, a technology and operations professional in Dubai, and the Group Head of Procurement and Supply Chain at Al Naboodah Group, who also signed the letter of support and noted that the "UI is interactive and easy to understand", that there is a "massive market gap", and that the team should now focus on real data and logistics. Feedback from the seller and the customer led to quick-add weights, required pickup slots, location pins and opening hours before checkout. The site was also shared with about 40 potential customers (outreach, not completed tests). Details: [docs/COMMUNITY_VALIDATION.md](docs/COMMUNITY_VALIDATION.md).

## What is real and what is simulated

| Real and working | Sample or simulated, and labelled so |
| --- | --- |
| Accounts and the three roles, with row-level security | Farms marked **Demo** and their products and orders |
| Listings, stock, reservations, pickup slots, delivery details | Market prices (simulated until farmers report real ones) |
| Resource Exchange requests and approvals | Card checkout: a locked test card, no provider, no money |
| Trip planner, saved trips, Google Maps route links | Trip distances: approximate, not road routing |
| Government dashboard figures (computed from the database) | The dashboard is a prototype, not connected to any government system |
| Arabic and English, light and dark themes | Visitor counts and events: shown as "not available" |

The assistant runs on language rules inside the app, not on an external AI model. UAE Pass, TAMM and ADAFSA integrations are planned, not built. Attractions in the trip planner are public places with approximate positions; they are not partners.

## What is in this repository

| Path | What it is |
| --- | --- |
| `apps/web` | The website: Next.js 16 (App Router), TypeScript, Tailwind CSS 4 |
| `supabase/migrations` | PostgreSQL schema, Row Level Security, business logic and storage policies |
| `apps/web/scripts/seed.mjs` | Seed script for clearly labelled demonstration data |
| `tests/db` | Database tests that run on plain PostgreSQL |
| `docs/STATUS.md` | What is built, what was tested and how, and what is still outstanding |
| `index.html` | The original single-file clickable prototype (still served by GitHub Pages) |

The mobile app (Expo) is not built yet. See `docs/STATUS.md`.

## How it works

- **One backend for every client.** All rules live in the database. The website (and later the mobile app) call the same tables and functions with the signed-in user's own session, so a rule cannot be skipped by using a different client.
- **Roles.** `customer`, `farmer`, `gov_admin`. People choose customer or farmer at sign-up. Government accounts are created by an administrator; nobody can promote themselves (blocked by column grants and a trigger).
- **Row Level Security on every table.** The public sees only verified farms and their live listings. Farmers see and edit only their own farms, products and orders. Customers see only their own reservations. Officials read aggregates, not individual orders.
- **Reservations cannot oversell.** `create_reservation` locks the stock rows, checks the quantity and decrements it in one transaction. Declining or cancelling returns the stock.
- **Surplus is separate stock.** A farm declares a quantity at a lower price for a time window. Followers of the farm are notified.
- **Guest orders.** A visitor can order without an account and track the order by its reference.
- **Payment.** Customers pay the farm directly on collection or delivery. The online checkout is a labelled simulation: no card details, no payment provider, no money moved.
- **Notifications come from real events** (database triggers and functions), never from sample rows.
- **Arabic and English, light and dark.** Language and theme are stored separately, in cookies (so the first paint is correct) and in the user's profile (so the choice follows them across devices). Arabic uses right-to-left layout.

### Database functions the clients call

| Function | Who | What it does |
| --- | --- | --- |
| `search_products(...)` | anyone | Marketplace search, filters, sorting, distance, paging |
| `create_reservation(...)` | signed-in customer | Atomic reservation with stock check |
| `update_reservation_status(id, status)` | farm member or the customer | Enforces the allowed status changes; restores stock when needed |
| `submit_farm_for_verification(...)` | farm member | Moves a draft farm to review |
| `review_farm(...)`, `set_farm_suspended(...)` | official with the permission | Approve, reject, suspend; written to the audit log |
| `gov_overview()`, `gov_farms_by_emirate()`, `gov_supply_by_region()`, `gov_surplus_by_month()` | government accounts | Aggregated figures for the dashboard and CSV export |
| `become_farmer()` | customer | Switches the account to a farmer account |

## Set up the backend (Supabase)

You need a Supabase project. When you create it, tick **Grant API access to new tables automatically** (the migrations then narrow those grants; the seed script's service role relies on them).

1. Create a project at supabase.com. Note the **Project URL**, the **anon key** and the **service_role key** (Project Settings → API).
2. Apply the migrations in order. Either:
   - Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`, or
   - SQL Editor: paste and run each file in `supabase/migrations`, lowest number first.
3. Authentication → URL Configuration:
   - Site URL: your site address (for local work, `http://localhost:3000`)
   - Redirect URLs: add `<site address>/auth/callback`
4. Authentication → Providers → Email: keep "Confirm email" on for production.

### Create a government account

Government accounts cannot be registered in the app. After the person has signed up normally, run this in the SQL Editor with their email:

```sql
update public.profiles set role = 'gov_admin'
where id = (select id from auth.users where email = 'person@example.gov.ae');

insert into public.gov_permissions (user_id, can_review_farms, can_suspend, can_export, emirate_scope)
select id, true, false, true, null   -- null scope = all emirates; or array['AUH']::public.emirate_code[]
from auth.users where email = 'person@example.gov.ae';
```

### Demonstration data (optional)

```bash
cd apps/web
SUPABASE_URL=https://<ref>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service role key> \
SEED_PASSWORD='<at least 10 characters>' \
npm run seed
```

This creates five fictional farms in Al Dhafra, twelve products, three surplus listings, three reservations and five demo accounts (three farmers, a customer, an official). Everything is flagged `is_demo` and shown with a "Demo" badge. `npm run seed -- --reset` removes it all.

The service-role key bypasses all security rules. Use it only for this script on your own machine. Never commit it and never add it to Vercel.

## Run the website locally

```bash
cd apps/web
cp .env.example .env.local     # then fill in the three values
npm install
npm run dev                    # http://localhost:3000
```

| Variable | Where | Meaning |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | web | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | Supabase anon (public) key |
| `NEXT_PUBLIC_SITE_URL` | web | Public address of the site, no trailing slash |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SEED_PASSWORD` | seed script only | Never in the web app or Vercel |

Without the first two variables the site still builds and runs, and says "Backend not connected" instead of showing made-up data.

## Deploy the website (Vercel)

Live at https://athar-uae.vercel.app (Vercel project root `apps/web`, region Mumbai). To deploy your own copy:

1. In Vercel, import the GitHub repository.
2. Set **Root Directory** to `apps/web`. Framework preset: Next.js. Build and install commands: defaults.
3. Add the three `NEXT_PUBLIC_` variables for Production (and Preview if you use it). `NEXT_PUBLIC_SITE_URL` is the production address.
4. Deploy. Then add `<production address>/auth/callback` to the Supabase redirect URLs and set the Supabase Site URL to the production address.
5. A custom domain only needs steps 3 and 4 repeated with the new address.

## Tests

```bash
# Database: schema, RLS, workflows and a 20-way concurrent reservation test.
# Needs an empty PostgreSQL 15+ database and a superuser. Never a real project.
DATABASE_URL=postgres://postgres@localhost:5432/athar_test ./tests/db/run.sh

# Website
cd apps/web && npm run typecheck && npm run lint && npm run build
```

`docs/STATUS.md` lists what each test covers and what has not been tested.

## Design

White and pale leaf-green surfaces, palm green for actions, tomato red for surplus deals and date gold for highlights, with a matching dark theme. Bricolage Grotesque for English headings, Manrope for interface text, IBM Plex Sans Arabic for Arabic. Fonts are bundled with the app. All colours come from the tokens in `apps/web/src/app/globals.css`.

Product and farm photos are from Wikimedia Commons under Creative Commons licences; each one is credited in `apps/web/public/images/CREDITS.md` and on the site's credits page.
