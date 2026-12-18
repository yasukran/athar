import Link from "next/link";
import type { ReactNode } from "react";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";

export default async function FarmerLayout({ children }: { children: ReactNode }) {
  await requireRole("farmer", "/farmer");
  const { t } = await getDict();
  const farms = await myFarms();
  // Links follow the person's tiers. Someone with no farm yet sees everything an owner would.
  const owner = farms.length === 0 || farms.some((f) => f.tier === "owner");
  const stock = owner || farms.some((f) => f.tier === "worker");
  const links = [
    ["/farmer", t.farmer.overview],
    ...(stock ? [["/farmer/products", t.farmer.products]] : []),
    ["/farmer/orders", t.farmer.orders],
    ...(stock ? [["/farmer/surplus", t.farmer.surplus]] : []),
    ...(stock ? [["/farmer/demand", t.demand.nav]] : []),
    ...(stock ? [["/farmer/market", t.mi.nav]] : []),
    ...(stock ? [["/farmer/resources", t.resources.nav]] : []),
    ...(stock ? [["/farmer/assistant", t.assistant.nav]] : []),
    ...(owner ? [["/farmer/team", t.farmer.team]] : []),
  ];
  return (
    <>
      <nav aria-label={t.farmer.title} className="mb-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-line pb-3 text-sm font-semibold">
        <span className="text-muted">{t.farmer.title}</span>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="hover:text-primary">{label}</Link>
        ))}
      </nav>
      {children}
    </>
  );
}
