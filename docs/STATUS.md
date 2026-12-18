# Athar: build status

Last updated 12 December 2026.

## Summary

The backend (database, security, business logic) and the website are written and connected to a live Supabase project (region: Mumbai). The core loop was run end to end in a browser against that project on 12 December 2026:

1. A farmer signed up, registered a farm, submitted it for verification and added a product.
2. The product was not visible to the public before approval.
3. A government account approved the farm.
4. A customer found the product by searching in English and in Arabic, and reserved 10 kg of 30 kg. Stock fell to 20 kg, and a request for more than the remaining stock was refused.
5. The farmer was notified and moved the order from accepted to completed. The customer was notified at each step.
6. The farmer declared 15 kg of surplus at a lower price. It appeared under the surplus filter and the follower was notified.
7. The government dashboard showed the matching figures, and the CSV export worked for the official and was refused (403) for a customer.

Three bugs were found and fixed during this run: the reservation reference used a function Supabase keeps in another schema; a farmer could not read back a farm they had just created; and Supabase's default table grants needed switching on for the service role.

Still not tested: photo uploads, password reset emails, delivery orders, suspending a farm, and the seed script. The website is not deployed yet. The mobile app has not been started. Email confirmation is switched off in the Supabase project for the pilot; switch it on, with a real email provider, before any public launch.

## Added on 13 December (written and database-tested; not yet run on the live site)

- **Farm team tiers:** owner, worker and driver, set per farm by the owner (`/farmer/team`). Workers manage products, stock, surplus and orders; drivers see accepted delivery orders and mark them delivered; only owners see sales figures and the team.
- **Bulk orders and demand:** customers and businesses post bulk requests (`/bulk`); owners and workers of verified farms see open demand and send offers (`/farmer/demand`); the customer accepts one.
- **Volunteers:** people offer time to help farms (`/volunteer`); owners of verified farms in the same emirate see the list.
- **Photographs:** twelve free-licence photos from Wikimedia Commons for the banner, categories, demo products and farm types, credited on `/credits`. Products without a photo show a drawing.
- **Maps:** the home page and each farm profile now show a map; maps zoom to fit the farms shown.
- **UAE Pass:** not built. The sign-in page shows a disabled "planned" button. See `docs/UAE_PASS.md`.

These need two database files run on the live project before they work there: `20261213000005_farm_team_roles.sql` and `20261213000006_bulk_requests_volunteers.sql`. Both pass `tests/db` (tiers, demand, offers, volunteers, permission checks).

## Done

| Area | State |
| --- | --- |
| Relational schema: 19 tables, enums, constraints, indexes, soft delete | Written, tested |
| Row Level Security on every table, least-privilege grants | Written, tested |
| Roles and self-promotion guard; government provisioning by administrator | Written, tested |
| Farm registration → verification request → review → audit log | Written, tested |
| Atomic reservations, stock restore on decline or cancel, status rules | Written, tested, including 20 concurrent reservations |
| Surplus listings with separate stock and time window | Written, tested |
| Notifications from real events (7 types) | Written, tested |
| Marketplace search function (text in both languages, filters, sort, distance, paging) | Written, tested |
| Government aggregates and review queue; export audit | Written, tested |
| Storage buckets and policies (photos public, documents private) | Written, **not tested** (needs Supabase Storage) |
| Seed and reset script for demo data | Written, **not run** (needs a Supabase project) |
| Website: design tokens, light/dark/system theme, Arabic/English with RTL | Written, checked in a browser |
| Website: home, marketplace, product, farms + map, farm profile | Written, tested end to end for the core loop; see Summary |
| Website: sign-up, sign-in, sign-out, password reset, email callback | Written, tested end to end for the core loop; see Summary |
| Website: customer account, reservations, saved items, notification centre | Written, tested end to end for the core loop; see Summary |
| Website: farmer portal (farms, verification, products, photos, orders, surplus, sales summary) | Written, tested end to end for the core loop; see Summary |
| Website: government dashboard, farm reviews, suspend, CSV export | Written, tested end to end for the core loop; see Summary |

## How the 22 required checks stand

"DB" means proven by `tests/db` on PostgreSQL. "Browser" means checked in a real browser on the running site. "Untested" means the code exists but was not exercised.

| # | Check | Result |
| --- | --- | --- |
| 1 | A farmer can register | DB (profile creation and role); web form untested |
| 2 | A farmer can submit a farm registration | DB; web form untested |
| 3 | An authorised administrator can review it | DB; web page untested |
| 4 | A farmer can create a product | DB; web form untested |
| 5 | The product appears in the marketplace | DB (visible only after verification) |
| 6 | A customer can search for it | DB (English and Arabic) |
| 7 | A customer can reserve produce | DB; web form untested |
| 8 | The farmer receives the reservation | DB (row visible, notification created) |
| 9 | The farmer can update the status | DB (allowed and refused transitions) |
| 10 | Inventory is updated correctly | DB (decrement, sold out at zero, restore on cancel) |
| 11 | A farmer can declare surplus | DB; web form untested |
| 12 | Surplus appears in the marketplace | DB |
| 13 | Dashboard statistics come from real records | DB (figures asserted against the test rows) |
| 14 | Unauthorised users cannot reach restricted data | DB (customer, other farmer, anonymous, self-promotion); redirect of signed-out visitors away from /farmer checked over HTTP |
| 15 | Arabic and English interfaces work | Browser (public pages only) |
| 16 | Website and mobile app share data | Not applicable yet: no mobile app |
| 17 | Dark and light themes work across pages | Browser (home, marketplace, register only) |
| 18 | Theme persists after refresh | Browser |
| 19 | Language persists after refresh | Browser |
| 20 | Arabic RTL works in both themes | Browser (public pages only) |
| 21 | Switching language does not reset theme | Browser |
| 22 | Switching theme does not reset language | Browser |
| + | Concurrent reservations | DB: 20 simultaneous requests for 3 kg against 30 kg; exactly 10 succeed, stock ends at 0 |

## Outstanding

In rough priority order.

1. Test what the first end-to-end run did not cover: photo uploads, password reset, delivery orders, farm suspension, the seed script.
2. **Deploy to Vercel** and configure auth redirect URLs.
3. **Mobile app (Expo React Native, Expo Router, EAS).** Not started. The backend is ready for it: the app would use the same tables and functions with `@supabase/supabase-js`.
4. Supporting-document upload in the verification form (bucket and policy exist; the form does not upload yet) and document viewing for reviewers.
5. Product and farm photo removal and reordering; profile pictures (bucket exists).
6. Collection time slots configured by the farm (customers currently propose a time).
7. Multi-item basket (the database function already accepts up to 20 items per farm; the website reserves one product at a time).
8. Email and push delivery of notifications (preferences are stored; only in-app delivery exists).
9. A scheduled job to call `expire_surplus()` (search already ignores listings past their window).
10. Rate limiting beyond Supabase's built-in auth limits.
11. Historical availability trends on the government dashboard (needs periodic snapshots; only current supply and monthly surplus are shown).
12. Accessibility audit with a screen reader, and automated browser tests.
13. A native Arabic speaker's review of all Arabic text.
14. Map: the website uses OpenStreetMap tiles through Leaflet (no key needed). Check the tile usage policy before real traffic, or switch to a keyed provider.

## Decisions worth knowing

- **Language is not in the URL.** It is a cookie, so switching language keeps the current page and form contents. The trade-off is that search engines see one language per visitor rather than two URLs.
- **Quantities in analytics are kilograms only.** Boxes, bunches and jars cannot be summed with kilograms, so they are counted as listings.
- **"Surplus sold" is not "waste prevented."** The dashboard reports declared, reserved, collected and unsold quantities and says so. It makes no waste-reduction claim.
- **Officials cannot read individual reservations.** They get aggregates and farm records only.
- **Farm phone numbers are public** on verified farm profiles, because that is how customers contact the farm.

## Added 18 December 2026

Market Intelligence and Fair Pricing, the Resource Exchange and the farm assistant. Details, data sources, the pricing model and what is simulated are in `docs/MARKET_INTELLIGENCE.md`. Database migration: `supabase/migrations/20261218000008_market_resources_assistant.sql`. Demo data: `supabase/demo_seed_4.sql`.
