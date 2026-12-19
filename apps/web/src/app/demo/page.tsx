import type { Metadata } from "next";
import Link from "next/link";
import { btn } from "@/components/ui";

export const metadata: Metadata = { title: "Athar: working MVP video" };

const FEATURES: [string, string][] = [
  ["Marketplace", "Customers browse verified farms, search and filter produce, see live prices and stock, and find surplus at a discount."],
  ["Ordering", "Sign in, then choose a collection slot inside the farm's opening hours or delivery to any emirate. Stock is reserved in the database in one transaction, so two people cannot buy the same box."],
  ["Card checkout (demo)", "A simulated checkout with a locked test card. No payment provider is connected and no money moves."],
  ["Farmer portal", "Add products with quick-add weights, manage stock, accept orders, mark surplus, set opening hours, and add workers and drivers with their own access."],
  ["Resource Exchange", "Farms list and request machinery, irrigation equipment, storage and transport."],
  ["Market Intelligence", "Price comparison, supply and demand, and a fair-price advisor. Simulated prices are labelled; real farmer-reported prices are kept separate."],
  ["Athar Assistant", "No technical skill needed. A farmer writes one sentence in Arabic or English and the assistant prepares the listing, checks the price and answers questions on weather and seasons. The farmer only checks and confirms."],
  ["Plan a visit", "A trip planner with farms and Al Dhafra attractions, an itinerary with estimated distances, booked pickups built in, and the route opened in Google Maps."],
  ["Government dashboard", "A prototype view for officials: farm verification, supply by region, orders and surplus monitoring. It is not connected to any government system."],
];

/** The page judges open: the video first, then what it shows in detail. */
export default function DemoPage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <h1 className="text-4xl">Athar: the working MVP</h1>
      <p className="max-w-prose text-muted">This video is the main walkthrough of the live platform. Every screen in it is the real site at athar-uae.vercel.app. Farms and prices marked Demo are sample data.</p>
      <video src="/athar-demo.mp4" controls playsInline preload="metadata" className="aspect-video w-full rounded-[20px] border border-line bg-black" />
      <p className="flex flex-wrap gap-2">
        <Link href="/" className={btn("primary")}>Open the live site</Link>
        <a href="https://github.com/yasukran/athar" className={btn("outline")}>GitHub repository</a>
        <a href="https://github.com/yasukran/athar/blob/main/JUDGES.md" className={btn("outline")}>Notes for judges</a>
      </p>
      <h2 className="text-2xl">What the video shows</h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        {FEATURES.map(([k, v]) => (
          <div key={k} className="card p-4">
            <dt className="font-semibold">{k}</dt>
            <dd className="mt-1 text-sm text-muted">{v}</dd>
          </div>
        ))}
      </dl>
      <h2 className="text-2xl">Try it yourself</h2>
      <p className="max-w-prose text-sm text-muted">Demo accounts (password: Password): customer@athar-demo.ae, farmer@athar-demo.ae, official@athar-demo.ae. They only hold sample data.</p>
      <h2 className="text-2xl">Supported by</h2>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/partners/al-naboodah.png" alt="Al Naboodah" className="h-24 w-auto rounded-[12px] border border-line bg-white p-2" />
        <p className="max-w-prose text-sm text-muted">Al Naboodah Group has signed a letter of support for the Athar student initiative. The signed letter is in the repository under docs.</p>
      </div>
    </div>
  );
}
