import type { Metadata } from "next";
import { declareSurplus, withdrawSurplus } from "@/app/actions/products";
import { ActionForm } from "@/components/ActionForm";
import { Badge, btn, Empty, Field, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { date, fill, isFuture, money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Surplus" };

type Listing = {
  id: string; quantity_declared: number; quantity_remaining: number; price_aed: number; available_until: string; status: string;
  products: { name_en: string | null; name_ar: string | null; unit: Unit } | null;
};

export default async function FarmerSurplusPage() {
  await requireRole("farmer", "/farmer/surplus");
  const { t, lang } = await getDict();
  const farms = await myFarms(["owner", "worker"]);
  const supabase = await db();
  const ids = farms.map((f) => f.id);
  const [products, listings] = ids.length
    ? await Promise.all([
        supabase!.from("products").select("id, name_en, name_ar, unit").in("farm_id", ids).is("deleted_at", null).neq("status", "archived").order("created_at", { ascending: false }),
        supabase!
          .from("surplus_listings")
          .select("id, quantity_declared, quantity_remaining, price_aed, available_until, status, products(name_en, name_ar, unit)")
          .in("farm_id", ids)
          .order("created_at", { ascending: false })
          .limit(200),
      ])
    : [{ data: [] }, { data: [] }];
  const rows = (listings.data ?? []) as unknown as Listing[];
  const options = (products.data ?? []) as { id: string; name_en: string | null; name_ar: string | null; unit: Unit }[];

  return (
    <>
      <PageHeader title={t.farmer.surplus} lead={t.farmer.surplusBody} />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
        <section className="h-fit border border-line bg-surface p-6">
          <h2 className="mb-4 text-xl">{t.farmer.declareSurplus}</h2>
          {options.length === 0 ? (
            <p className="text-sm text-muted">{t.farmer.noProducts}</p>
          ) : (
            <ActionForm action={declareSurplus} submitLabel={t.farmer.declareSurplus}>
              <Field label={t.farmer.sProduct} htmlFor="product_id">
                <select id="product_id" name="product_id" className="field-input">
                  {options.map((p) => (
                    <option key={p.id} value={p.id}>{pick(lang, p.name_en, p.name_ar)} ({t.units[p.unit]})</option>
                  ))}
                </select>
              </Field>
              <Field label={t.farmer.sQuantity} htmlFor="quantity">
                <input id="quantity" name="quantity" type="number" required min="0.01" step="0.01" className="field-input" dir="ltr" />
              </Field>
              <Field label={t.farmer.sPrice} htmlFor="price_aed">
                <input id="price_aed" name="price_aed" type="number" required min="0.01" step="0.01" className="field-input" dir="ltr" />
              </Field>
              <Field label={t.farmer.sUntil} htmlFor="available_until">
                <input id="available_until" name="available_until" type="datetime-local" required className="field-input" />
              </Field>
              <Field label={`${t.farmer.sNote} (${t.common.optional})`} htmlFor="note">
                <textarea id="note" name="note" rows={2} maxLength={500} className="field-input" />
              </Field>
            </ActionForm>
          )}
        </section>

        <section>
          {rows.length === 0 ? (
            <Empty>{t.farmer.noSurplus}</Empty>
          ) : (
            <ul className="divide-y divide-line border border-line bg-surface">
              {rows.map((s) => {
                const live = s.status === "active" && isFuture(s.available_until);
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {pick(lang, s.products?.name_en, s.products?.name_ar)}
                        <Badge tone={live ? "terra" : "neutral"}>{live ? t.market.surplusBadge : s.status === "sold_out" ? t.market.soldOut : t.productStatus.archived}</Badge>
                      </p>
                      <p className="text-sm text-muted tabular-nums">
                        {fill(t.farmer.remaining, { n: num(lang, s.quantity_remaining), total: num(lang, s.quantity_declared) })}{" "}
                        {s.products ? t.units[s.products.unit] : ""} · {money(lang, s.price_aed)} {t.common.aed} · {date(lang, s.available_until, true)}
                      </p>
                    </div>
                    {live ? (
                      <form action={withdrawSurplus}>
                        <input type="hidden" name="id" value={s.id} />
                        <button type="submit" className={btn("danger", "sm")}>{t.farmer.withdraw}</button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
