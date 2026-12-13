import type { Metadata } from "next";
import Link from "next/link";
import { acceptBulkOffer, closeBulkRequest, createBulkRequest } from "@/app/actions/community";
import { ActionForm } from "@/components/ActionForm";
import { Badge, btn, Empty, Field, Notice, PageHeader } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { date, fill, isoDay, money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import { EMIRATES, UNITS, type Emirate, type Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Bulk orders" };

type Offer = {
  id: string; price_aed: number; quantity: number; message: string | null; status: "pending" | "accepted" | "declined";
  farms: { id: string; name_en: string | null; name_ar: string | null; phone: string } | null;
};
type Request = {
  id: string; business_name: string | null; product_name: string; quantity: number; unit: Unit; needed_by: string;
  emirate: Emirate; fulfilment: "pickup" | "delivery"; repeats_weekly: boolean; status: "open" | "matched" | "closed";
  bulk_offers: Offer[];
};

export default async function BulkPage() {
  const { t, lang } = await getDict();
  const session = await getSession();
  const { categories } = await getReference();
  const supabase = await db();

  let requests: Request[] = [];
  if (session && supabase) {
    const { data } = await supabase
      .from("bulk_requests")
      .select("id, business_name, product_name, quantity, unit, needed_by, emirate, fulfilment, repeats_weekly, status, bulk_offers(id, price_aed, quantity, message, status, farms(id, name_en, name_ar, phone))")
      .eq("customer_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    requests = (data ?? []) as unknown as Request[];
  }
  const tomorrow = isoDay(1);

  return (
    <>
      <PageHeader title={t.bulk.title} lead={t.bulk.lead} />
      {!session ? (
        <div className="grid gap-4">
          <Notice>{t.bulk.loginFirst}</Notice>
          <p className="flex flex-wrap gap-3">
            <Link href="/auth/login?next=/bulk" className={btn("primary")}>{t.nav.login}</Link>
            <Link href="/auth/register" className={btn("outline")}>{t.nav.register}</Link>
          </p>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <section className="h-fit border border-line bg-surface p-6">
            <h2 className="mb-4 text-xl">{t.bulk.formTitle}</h2>
            <ActionForm action={createBulkRequest} submitLabel={t.bulk.submit} successMessage={t.bulk.posted}>
              <Field label={`${t.bulk.business} (${t.common.optional})`} htmlFor="business_name">
                <input id="business_name" name="business_name" maxLength={120} className="field-input" />
              </Field>
              <Field label={t.bulk.product} htmlFor="product_name" hint={t.bulk.productHint}>
                <input id="product_name" name="product_name" required minLength={2} maxLength={120} className="field-input" />
              </Field>
              <Field label={t.market.category} htmlFor="category_id">
                <select id="category_id" name="category_id" className="field-input">
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{pick(lang, c.name_en, c.name_ar)}</option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.product.quantity} htmlFor="quantity">
                  <input id="quantity" name="quantity" type="number" required min="1" step="0.5" className="field-input" dir="ltr" />
                </Field>
                <Field label={t.farmer.p.unit} htmlFor="unit">
                  <select id="unit" name="unit" className="field-input" defaultValue="kg">
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{t.units[u]}</option>
                    ))}
                  </select>
                </Field>
                <Field label={t.bulk.neededBy} htmlFor="needed_by">
                  <input id="needed_by" name="needed_by" type="date" required min={tomorrow} className="field-input" />
                </Field>
                <Field label={t.market.emirate} htmlFor="emirate">
                  <select id="emirate" name="emirate" className="field-input" defaultValue="AUH">
                    {EMIRATES.map((e) => (
                      <option key={e} value={e}>{t.emirates[e]}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <fieldset className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="fulfilment" value="delivery" defaultChecked /> {t.product.delivery}</label>
                <label className="flex items-center gap-2"><input type="radio" name="fulfilment" value="pickup" /> {t.product.pickup}</label>
              </fieldset>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="repeats_weekly" /> {t.bulk.weekly}</label>
              <Field label={t.product.phone} htmlFor="phone" hint={t.product.phoneHint}>
                <input id="phone" name="phone" type="tel" required defaultValue={session.profile.phone ?? ""} className="field-input" dir="ltr" />
              </Field>
              <Field label={`${t.product.note} (${t.common.optional})`} htmlFor="note">
                <textarea id="note" name="note" rows={2} maxLength={500} className="field-input" />
              </Field>
            </ActionForm>
          </section>

          <section>
            <h2 className="mb-4 text-xl">{t.bulk.mine}</h2>
            {requests.length === 0 ? (
              <Empty>{t.bulk.none}</Empty>
            ) : (
              <div className="grid gap-4">
                {requests.map((r) => (
                  <article key={r.id} className="grid gap-3 border border-line bg-surface p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold">
                        {r.product_name} · <span className="tabular-nums">{num(lang, r.quantity)} {t.units[r.unit]}</span>
                      </h3>
                      <Badge tone={r.status === "open" ? "terra" : r.status === "matched" ? "green" : "neutral"}>{t.bulk.status[r.status]}</Badge>
                    </div>
                    <p className="text-sm text-muted">
                      {t.bulk.neededBy}: {date(lang, r.needed_by)} · {t.emirates[r.emirate]} · {r.fulfilment === "delivery" ? t.product.delivery : t.product.pickup}
                      {r.repeats_weekly ? ` · ${t.bulk.weekly}` : ""}
                    </p>
                    <div>
                      <h4 className="mb-2 text-sm font-semibold">{t.bulk.offers}</h4>
                      {r.bulk_offers.length === 0 ? (
                        <p className="text-sm text-muted">{t.bulk.noOffers}</p>
                      ) : (
                        <ul className="divide-y divide-line border border-line">
                          {r.bulk_offers.map((o) => (
                            <li key={o.id} className="grid gap-2 px-4 py-3 text-sm">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold">
                                  {o.farms ? <Link href={`/farms/${o.farms.id}`} className="hover:text-terra">{pick(lang, o.farms.name_en, o.farms.name_ar)}</Link> : "-"}
                                </span>
                                <Badge tone={o.status === "accepted" ? "green" : o.status === "pending" ? "terra" : "neutral"}>{t.bulk.offerStatus[o.status]}</Badge>
                              </div>
                              <p className="tabular-nums">
                                {fill(t.bulk.perUnit, { price: money(lang, o.price_aed), unit: t.units[r.unit] })} · {num(lang, o.quantity)} {t.units[r.unit]}
                              </p>
                              {o.message ? <p className="text-muted">{o.message}</p> : null}
                              {o.status === "accepted" ? (
                                <p className="text-muted">
                                  {t.bulk.matchedNote} <span dir="ltr">{o.farms?.phone}</span>
                                </p>
                              ) : null}
                              {r.status === "open" && o.status === "pending" ? (
                                <form action={acceptBulkOffer}>
                                  <input type="hidden" name="offer_id" value={o.id} />
                                  <button type="submit" className={btn("primary", "sm")}>{t.bulk.accept}</button>
                                </form>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {r.status === "open" ? (
                      <form action={closeBulkRequest}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className={btn("quiet", "sm")}>{t.bulk.close}</button>
                      </form>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
