import Link from "next/link";
import type { ReactNode } from "react";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export default async function FarmerLayout({ children }: { children: ReactNode }) {
  await requireRole("farmer", "/farmer");
  const { t } = await getDict();
  const links = [
    ["/farmer", t.farmer.overview],
    ["/farmer/products", t.farmer.products],
    ["/farmer/orders", t.farmer.orders],
    ["/farmer/surplus", t.farmer.surplus],
  ];
  return (
    <>
      <nav aria-label={t.farmer.title} className="mb-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-line pb-3 text-sm font-semibold">
        <span className="text-muted">{t.farmer.title}</span>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="hover:text-terra">{label}</Link>
        ))}
      </nav>
      {children}
    </>
  );
}
