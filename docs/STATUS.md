# Athar: build status

Last updated 12 December 2026.

## Summary

The backend (database, security, business logic) and the website are written. The database logic is tested on real PostgreSQL. The website compiles, passes type-checking and linting, and its language and theme behaviour was checked in a browser.

**The website has not been run against a real Supabase project**, because no project or credentials were available in the build session. Sign-in, the marketplace, reservations, the farmer portal, the government dashboard and photo uploads are therefore written and type-checked but not exercised end to end. Expect to find and fix integration bugs on first connection. Nothing is deployed.

The mobile app has not been started.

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
| Website: home, marketplace, product, farms + map, farm profile | Written, **not tested against a backend** |
| Website: sign-up, sign-in, sign-out, password reset, email callback | Written, **not tested against a backend** |
| Website: customer account, reservations, saved items, notification centre | Written, **not tested against a backend** |
| Website: farmer portal (farms, verification, products, photos, orders, surplus, sales summary) | Written, **not tested against a backend** |
| Website: government dashboard, farm reviews, suspend, CSV export | Written, **not tested against a backend** |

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

1. **Connect a Supabase project and test the website end to end.** Fix what breaks. Run the seed.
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
