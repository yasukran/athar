import type { Metadata } from "next";
import Link from "next/link";
import { FarmCard } from "@/components/cards";
import { Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { money, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { FarmRow, Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedPage() {
  const session = await requireUser("/account/saved");
  const { t, lang } = await getDict();
  const supabase = await db();
  const [farms, products] = await Promise.all([
    supabase!.from("saved_farms").select("farms(*, regions(name_en, name_ar))").eq("user_id", session.userId),
    supabase!.from("saved_products").select("products(id, name_en, name_ar, price_aed, unit, status)").eq("user_id", session.userId),
  ]);
  const savedFarms = ((farms.data ?? []) as unknown as { farms: FarmRow | null }[]).map((r) => r.farms).filter((f): f is FarmRow => !!f);
  type P = { id: string; name_en: string | null; name_ar: string | null; price_aed: number; unit: Unit; status: string };
  const savedProducts = ((products.data ?? []) as unknown as { products: P | null }[]).map((r) => r.products).filter((p): p is P => !!p);

  return (
    <>
      <PageHeader title={t.account.saved} />
      <section>
        <h2 className="mb-4 text-xl">{t.account.savedFarms}</h2>
        {savedFarms.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {savedFarms.map((f) => (
              <FarmCard key={f.id} f={f} t={t} lang={lang} />
            ))}
          </div>
        ) : (
          <Empty>{t.account.noSaved}</Empty>
        )}
      </section>
      <section className="mt-10">
        <h2 className="mb-4 text-xl">{t.account.savedProducts}</h2>
        {savedProducts.length > 0 ? (
          <ul className="divide-y divide-line border border-line bg-surface">
            {savedProducts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <Link href={`/products/${p.id}`} className="font-semibold hover:text-terra">{pick(lang, p.name_en, p.name_ar)}</Link>
                <span className="text-sm text-muted tabular-nums">
                  {money(lang, p.price_aed)} {t.common.aed} {t.common.per} {t.units[p.unit]}
                  {p.status === "sold_out" ? ` · ${t.market.soldOut}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t.account.noSaved}</Empty>
        )}
      </section>
    </>
  );
}
