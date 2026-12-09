# Athar: UAE farm-to-community platform

Team Athar · Tatweer Edition 2 · Track 2: Community

Team: Hamid Abbas (leader), Ahmed Kamran, Izaan Ali

> Student prototype. Not an official government service. All farms, listings and figures in the prototype are sample data.

## The problem

Al Dhafra, especially Liwa, has a deep agricultural heritage, yet most family-run farms still sell through traditional channels and intermediaries. Residents and visitors cannot easily see which farms have fresh produce or how to buy it, and visitors who discover local products at a festival cannot keep buying after they leave. Good harvests go unsold, which means lost income and avoidable food waste.

## What we are building

A website that starts in Al Dhafra and is designed to scale to all seven emirates. It has three parts:

1. **Farm portal.** Any UAE farm can register, create a profile and post what is available now, with price and quantity.
2. **Public marketplace.** Residents, visitors and businesses search by area or product, see what is fresh, and reserve directly from the farm.
3. **Government dashboard.** Authorities see registered farms, supply by region and unsold surplus, so they can direct support and measure food loss.

## How it fits UAE priorities

- **Plant the Emirates and the National Agriculture Centre:** better marketing of local produce and 50% less agricultural waste.
- **National Food Security Strategy 2051:** sustainable local production enabled by technology.
- **ne'ma:** halving food loss and waste by 2030.
- **Digital government:** designed to use UAE Pass for sign-in and to complement TAMM and ADAFSA services. These integrations are proposed, not yet in place.

## Prototype

`index.html` is a single-file clickable prototype with no build step. Open it in a browser, or serve it with GitHub Pages.

It includes:

- Marketplace with search, emirate and product filters, and surplus listings
- Reservation flow (demo only, no real orders)
- Farm directory with a schematic map
- Farm registration and listing forms
- Government dashboard with supply, surplus alerts and farm approval
- English and Arabic, with right-to-left layout

The look follows the UAE Design System guidelines (designsystem.gov.ae): gold primary colour, Inter and Roboto in English, Alexandria and Noto Kufi Arabic in Arabic. It uses no government logos or emblems.

## Roadmap

1. Validate with farmers and visitors at the Liwa festival and with ADAFSA extension staff
2. Design user flows for farmer, customer and government users
3. Build the full version (Next.js, Postgres, real maps, role-based access)
4. Pilot with 5 to 10 Liwa farms
5. Measure farms registered, listings, orders and surplus saved
6. Open registration to other emirates and propose integration to government partners

## Turn on GitHub Pages

Settings → Pages → Source: "Deploy from a branch" → Branch: `main`, folder `/ (root)` → Save. The site appears at `https://yasukran.github.io/<repository-name>/` after a minute or two.
