import type { Metadata } from "next";
import Link from "next/link";
import { Badge, btn, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { FarmStatus, Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Farmer portal" };

type Sale = {
  status: string;
  total_aed: number;
  reservation_items: { product_name_en: string | null; product_name_ar: string | null; unit: Unit; quantity: number; unit_price_aed: number }[];
};

export default async function FarmerHome() {
  await requireRole("farmer", "/farmer");
  const { t, lang } = await getDict();
  const farms = await myFarms();
  const supabase = await db();
  const owned = farms.filter((f) => f.tier === "owner");
  const isOwner = farms.length === 0 || owned.length > 0;

  // Sales figures are for owners only, computed from the farm's own reservation rows.
  let completed = 0;
  let value = 0;
  let open = 0;
  const byProduct = new Map<string, { name: string; unit: Unit; quantity: number; revenue: number }>();
  if (owned.length > 0) {
    const { data } = await supabase!
      .from("reservations")
      .select("status, total_aed, reservation_items(product_name_en, product_name_ar, unit, quantity, unit_price_aed)")
      .in("farm_id", owned.map((f) => f.id))
      .limit(5000);
    for (const r of (data ?? []) as unknown as Sale[]) {
      if (["pending", "accepted", "preparing", "ready"].includes(r.status)) open += 1;
      if (r.status !== "completed") continue;
      completed += 1;
      value += Number(r.total_aed);
      for (const i of r.reservation_items) {
        const name = pick(lang, i.product_name_en, i.product_name_ar);
        const row = byProduct.get(name) ?? { name, unit: i.unit, quantity: 0, revenue: 0 };
        row.quantity += Number(i.quantity);
        row.revenue += Number(i.quantity) * Number(i.unit_price_aed);
        byProduct.set(name, row);
      }
    }
  }
  const products = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue);
  const cell = "px-4 py-2.5 text-start";
  const numCell = "px-4 py-2.5 text-end tabular-nums";

  return (
    <>
      <PageHeader
        title={t.farmer.title}
        actions={isOwner ? <Link href="/farmer/farms/new" className={btn("primary", "sm")}>{t.farmer.newFarm}</Link> : null}
      />

      {!isOwner ? (
        <div className="mb-8">
          <Notice>{farms.some((f) => f.tier === "worker") ? t.farmer.workerHome : t.farmer.driverHome}</Notice>
        </div>
      ) : null}

      {owned.length > 0 ? (
        <section>
          <h2 className="mb-4 text-xl">{t.farmer.salesTitle}</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label={t.farmer.salesOpen} value={num(lang, open, 0)} tone="terra" />
            <Stat label={t.farmer.salesCompleted} value={num(lang, completed, 0)} tone="green" />
            <Stat label={t.farmer.salesValue} value={money(lang, value)} />
          </div>
          <h3 className="mb-3 mt-8 text-lg font-semibold">{t.farmer.salesByProduct}</h3>
          {products.length === 0 ? (
            <Empty>{t.farmer.noSales}</Empty>
          ) : (
            <div className="overflow-x-auto border border-line bg-surface">
              <table className="w-full text-sm">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th className={cell}>{t.farmer.sProduct}</th>
                    <th className={numCell}>{t.farmer.qtySold}</th>
                    <th className={numCell}>{t.farmer.revenue}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {products.map((p) => (
                    <tr key={p.name}>
                      <td className={cell}>{p.name}</td>
                      <td className={numCell}>{num(lang, p.quantity)} {t.units[p.unit]}</td>
                      <td className={numCell}>{money(lang, p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-muted">{t.farmer.revenueNote}</p>
        </section>
      ) : null}

      <section className="mt-10">
        <h2 className="mb-4 text-xl">{t.farmer.myFarms}</h2>
        {farms.length === 0 ? (
          <Empty>{t.farmer.noFarms}</Empty>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {farms.map((f) => {
              const status = f.status as FarmStatus;
              return (
                <li key={f.id} className="grid gap-2 border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">{pick(lang, f.name_en, f.name_ar)}</h3>
                    <Badge tone={status === "verified" ? "green" : status === "pending" ? "terra" : status === "draft" ? "neutral" : "danger"}>
                      {t.farmStatus[status]}
                    </Badge>
                  </div>
                  <p className="text-sm">
                    <span className="text-muted">{t.farmer.yourTier}:</span> <span className="font-semibold">{t.farmer.tiers[f.tier]}</span>
                  </p>
                  <p className="text-sm text-muted">{f.tier === "owner" ? t.farmer.statusHelp[status] : t.farmer.tierHelp[f.tier]}</p>
                  <div className="flex flex-wrap gap-2">
                    {f.tier === "owner" ? <Link href={`/farmer/farms/${f.id}`} className={btn("outline", "sm")}>{t.farmer.editFarm}</Link> : null}
                    {status === "verified" ? <Link href={`/farms/${f.id}`} className={btn("quiet", "sm")}>{t.farm.open}</Link> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
