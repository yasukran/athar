import type { Metadata } from "next";
import { sendBulkOffer } from "@/app/actions/community";
import { ActionForm } from "@/components/ActionForm";
import { Badge, BarRow, Empty, Field, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { date, fill, isoDay, money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference, myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Emirate, Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Demand" };

type Request = {
  id: string; business_name: string | null; category_id: string; product_name: string; quantity: number; unit: Unit;
  needed_by: string; emirate: Emirate; fulfilment: "pickup" | "delivery"; repeats_weekly: boolean; contact_phone: string;
  note: string | null; status: "open" | "matched" | "closed";
};
type Sent = { id: string; request_id: string; farm_id: string; price_aed: number; quantity: number; status: "pending" | "accepted" | "declined"; bulk_requests: Request | null };
type Volunteer = { user_id: string; full_name: string; phone: string; emirate: Emirate; availability: string; note: string | null };

export default async function DemandPage() {
  await requireRole("farmer", "/farmer/demand");
  const { t, lang } = await getDict();
  // Demand is for owners and workers of verified farms; the database applies the same rule.
  const farms = (await myFarms(["owner", "worker"])).filter((f) => f.status === "verified");
  if (farms.length === 0) {
    return (
      <>
        <PageHeader title={t.demand.title} lead={t.demand.lead} />
        <Notice>{t.demand.needVerified}</Notice>
      </>
    );
  }
  const supabase = await db();
  const { categories } = await getReference();
  const farmIds = farms.map((f) => f.id);
  const ownsAny = farms.some((f) => f.tier === "owner");
  const [summary, open, sent, volunteers] = await Promise.all([
    supabase!.rpc("open_demand"),
    supabase!.from("bulk_requests").select("*").eq("status", "open").gte("needed_by", isoDay()).order("needed_by").limit(100),
    supabase!.from("bulk_offers").select("id, request_id, farm_id, price_aed, quantity, status, bulk_requests(*)").in("farm_id", farmIds).order("created_at", { ascending: false }).limit(100),
    ownsAny ? supabase!.from("volunteers").select("*").order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
  const rows = (summary.data ?? []) as { category_id: string; requests: number; total_kg: number }[];
  const requests = (open.data ?? []) as Request[];
  const offers = (sent.data ?? []) as unknown as Sent[];
  const people = (volunteers.data ?? []) as Volunteer[];
  const categoryName = new Map(categories.map((c) => [c.id, pick(lang, c.name_en, c.name_ar)]));
  const offered = new Set(offers.map((o) => `${o.request_id}:${o.farm_id}`));
  const max = Math.max(0, ...rows.map((r) => Number(r.requests)));

  return (
    <>
      <PageHeader title={t.demand.title} lead={t.demand.lead} />

      <section>
        <h2 className="mb-4 text-xl">{t.demand.summary}</h2>
        {rows.length === 0 ? (
          <Empty>{t.demand.none}</Empty>
        ) : (
          <div className="grid gap-3 border border-line bg-surface p-4">
            {rows.map((r) => (
              <BarRow
                key={r.category_id}
                label={categoryName.get(r.category_id) ?? r.category_id}
                value={Number(r.requests)}
                max={max}
                tone="terra"
                display={`${fill(t.demand.requests, { n: num(lang, r.requests, 0) })} · ${num(lang, r.total_kg, 0)} ${t.units.kg}`}
              />
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-xl">{t.demand.openRequests}</h2>
        {requests.length === 0 ? (
          <Empty>{t.demand.none}</Empty>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {requests.map((r) => {
              const available = farms.filter((f) => !offered.has(`${r.id}:${f.id}`));
              return (
                <article key={r.id} className="grid content-start gap-3 border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">
                      {r.product_name} · <span className="tabular-nums">{num(lang, r.quantity)} {t.units[r.unit]}</span>
                    </h3>
                    <Badge>{categoryName.get(r.category_id) ?? r.category_id}</Badge>
                  </div>
                  <p className="text-sm text-muted">
                    {r.business_name ? `${t.demand.from} ${r.business_name} · ` : ""}
                    {t.emirates[r.emirate]} · {r.fulfilment === "delivery" ? t.product.delivery : t.product.pickup}
                    <br />
                    {t.bulk.neededBy}: {date(lang, r.needed_by)}
                    {r.repeats_weekly ? ` · ${t.bulk.weekly}` : ""}
                  </p>
                  {r.note ? <p className="border-s-2 border-line ps-3 text-sm text-muted">{r.note}</p> : null}
                  {available.length === 0 ? (
                    <Notice tone="success">{t.demand.offerSent}</Notice>
                  ) : (
                    <details className="border-t border-line pt-3">
                      <summary className="cursor-pointer font-semibold text-primary">{t.demand.offerTitle}</summary>
                      <div className="mt-3">
                        <ActionForm action={sendBulkOffer} submitLabel={t.demand.offerSubmit} successMessage={t.demand.offerSent}>
                          <input type="hidden" name="request_id" value={r.id} />
                          <Field label={t.farmer.p.farm} htmlFor={`farm-${r.id}`}>
                            <select id={`farm-${r.id}`} name="farm_id" className="field-input">
                              {available.map((f) => (
                                <option key={f.id} value={f.id}>{pick(lang, f.name_en, f.name_ar)}</option>
                              ))}
                            </select>
                          </Field>
                          <div className="grid grid-cols-2 gap-3">
                            <Field label={t.demand.offerPrice} htmlFor={`price-${r.id}`}>
                              <input id={`price-${r.id}`} name="price_aed" type="number" required min="0.01" step="0.01" className="field-input" dir="ltr" />
                            </Field>
                            <Field label={`${t.demand.offerQty} (${t.units[r.unit]})`} htmlFor={`qty-${r.id}`}>
                              <input id={`qty-${r.id}`} name="quantity" type="number" required min="0.01" step="0.01" defaultValue={r.quantity} className="field-input" dir="ltr" />
                            </Field>
                          </div>
                          <Field label={`${t.demand.offerMessage} (${t.common.optional})`} htmlFor={`msg-${r.id}`}>
                            <textarea id={`msg-${r.id}`} name="message" rows={2} maxLength={500} className="field-input" />
                          </Field>
                        </ActionForm>
                      </div>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-xl">{t.demand.myOffers}</h2>
        {offers.length === 0 ? (
          <Empty>{t.demand.noOffersSent}</Empty>
        ) : (
          <ul className="divide-y divide-line border border-line bg-surface">
            {offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="font-semibold">{o.bulk_requests?.product_name ?? "-"}</span>
                  <span className="tabular-nums text-muted">
                    {" "}· {num(lang, o.quantity)} {o.bulk_requests ? t.units[o.bulk_requests.unit] : ""} · {money(lang, o.price_aed)} {t.common.aed}
                  </span>
                  {o.status === "accepted" && o.bulk_requests ? (
                    <>
                      <br />
                      <span className="text-muted">{t.demand.contact}: {o.bulk_requests.business_name ?? ""} </span>
                      <span dir="ltr">{o.bulk_requests.contact_phone}</span>
                    </>
                  ) : null}
                </span>
                <Badge tone={o.status === "accepted" ? "green" : o.status === "pending" ? "terra" : "neutral"}>{t.bulk.offerStatus[o.status]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      {ownsAny ? (
        <section className="mt-10">
          <h2 className="text-xl">{t.demand.volunteers}</h2>
          <p className="mb-4 mt-1 text-sm text-muted">{t.demand.volunteersBody}</p>
          {people.length === 0 ? (
            <Empty>{t.demand.noVolunteers}</Empty>
          ) : (
            <ul className="divide-y divide-line border border-line bg-surface">
              {people.map((v) => (
                <li key={v.user_id} className="flex flex-wrap items-baseline justify-between gap-3 px-4 py-3 text-sm">
                  <span>
                    <span className="font-semibold">{v.full_name}</span> · {t.emirates[v.emirate]}
                    <br />
                    <span className="text-muted">{v.availability}{v.note ? ` · ${v.note}` : ""}</span>
                  </span>
                  <span dir="ltr">{v.phone}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}
