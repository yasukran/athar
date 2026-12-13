# Athar (أثر)

A farm-to-community platform for the UAE, starting in Al Dhafra (Liwa and the communities around it) and designed to grow to all seven emirates. Farms list what they have, customers and businesses reserve it directly, and authorised officials see aggregated supply and surplus.

Team Athar · Tatweer Edition 2 · Track 2: Community · Hamid Abbas (leader), Ahmed Kamran, Izaan Ali

> Athar is a pilot built by a student team. It is not a government service and has no official partnership with any government entity. UAE Pass, TAMM and ADAFSA integrations are planned, not built.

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
- **No online payment.** Customers reserve and pay the farm directly. Nothing in the code pretends to take payment.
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

Not done yet: it needs your Vercel and Supabase accounts.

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

Palette from Al Dhafra: date-palm green, olive, sandstone, terracotta, paper and earth brown, with a deliberately designed dark theme (earthy charcoal and dark olive, not inverted). Fraunces for English headings, Manrope for interface text, IBM Plex Sans Arabic for Arabic. Fonts are bundled with the app, so nothing is fetched from a font service at run time. All colours come from the tokens in `apps/web/src/app/globals.css`.

There is no photography in the repository. Farms and products without photos show a drawn palm-frond mark; real photos appear when farmers upload them.
