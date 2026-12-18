import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, btn, Notice } from "@/components/ui";
import { date, money, num, pick } from "@/lib/format";
import { hoursText, mapLink } from "@/lib/hours";
import { getDict } from "@/lib/i18n";
import { orderByReference } from "@/lib/orders";

export const metadata: Metadata = { title: "Your order" };

const FLOW = ["pending", "accepted", "preparing", "ready", "completed"] as const;

/** Order confirmation and tracking. Guests come back to this page with their reference. */
export default async function OrderPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ new?: string }> }) {
  const { reference } = await params;
  const isNew = (await searchParams).new === "1";
  const { t, lang } = await getDict();
  const o = await orderByReference(reference);
  if (!o) notFound();
  const at = FLOW.indexOf(o.status as (typeof FLOW)[number]);
  const paid = o.payment_status === "demo_paid";
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      {isNew ? (
        <div className="grid justify-items-center gap-3 rounded-[24px] bg-olive-soft p-8 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-ink">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <h1 className="text-4xl">{t.checkout.confirmTitle}</h1>
          <p className="max-w-md text-muted">{t.checkout.confirmBody}</p>
        </div>
      ) : (
        <h1 className="text-4xl">{t.checkout.order}</h1>
      )}
      {paid && isNew ? <Notice tone="success">{t.checkout.paidLine}</Notice> : null}

      <section className="card grid gap-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-display text-2xl font-bold tabular-nums" dir="ltr">{o.reference}</p>
          <span className="flex flex-wrap gap-1.5">
            <Badge tone={paid ? "green" : "neutral"}>{paid ? t.checkout.paidBadge : t.checkout.unpaidBadge}</Badge>
            <Badge tone={at >= 0 ? "green" : "danger"}>{t.resStatus[o.status]}</Badge>
          </span>
        </div>
        {at >= 0 ? (
          <ol className="grid grid-cols-5 gap-1 text-center text-xs">
            {FLOW.map((s, i) => (
              <li key={s} className="grid gap-1.5">
                <span className={`h-1.5 rounded-full ${i <= at ? "bg-primary" : "bg-surface-2"}`} />
                <span className={i <= at ? "font-semibold" : "text-muted"}>{t.checkout.steps[s]}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-danger">{t.checkout.stopped}</p>
        )}
        <ul className="grid gap-2 border-t border-line pt-4 text-sm">
          {o.items.map((i, n) => (
            <li key={n} className="flex justify-between gap-3">
              <span>
                {pick(lang, i.name_en, i.name_ar)} <span className="text-muted">× {num(lang, i.quantity)} {t.units[i.unit]}</span>
              </span>
              <span className="tabular-nums">{money(lang, Number(i.quantity) * Number(i.unit_price_aed))} {t.common.aed}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-baseline justify-between border-t border-line pt-4">
          <span className="text-sm text-muted">{t.account.total}</span>
          <span className="font-display text-3xl font-bold tabular-nums">
            {money(lang, o.total_aed)} <span className="text-sm font-normal text-muted">{t.common.aed}</span>
          </span>
        </p>
        {o.fulfilment === "pickup" ? (
          <div className="grid gap-1.5 rounded-[12px] bg-olive-soft p-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="green">{t.pickup.badgePickup}</Badge>
              {o.pickup_at ? (
                <span>
                  {t.pickup.yourSlot}: <b className="tabular-nums">{date(lang, o.pickup_at, true)}</b>
                </span>
              ) : null}
            </p>
            {o.farm_hours ? <p>{t.pickup.hours}: <span className="tabular-nums">{hoursText(o.farm_hours, t, lang)}</span></p> : null}
            <p className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
              {o.farm_latitude !== null && o.farm_longitude !== null ? (
                <a href={mapLink(Number(o.farm_latitude), Number(o.farm_longitude))} target="_blank" rel="noreferrer" className="underline underline-offset-4">{t.pickup.openMap}</a>
              ) : null}
              {o.pickup_at ? <Link href={`/visit?stops=${o.farm_id}&date=${o.pickup_at.slice(0, 10)}`} className="underline underline-offset-4">{t.pickup.addToTrip}</Link> : null}
            </p>
          </div>
        ) : (
          <p><Badge tone="terra">{t.pickup.badgeDelivery}</Badge></p>
        )}
        <p className="text-sm text-muted">
          <Link href={`/farms/${o.farm_id}`} className="font-semibold text-ink underline underline-offset-4">{pick(lang, o.farm_name_en, o.farm_name_ar)}</Link>
          {o.farm_phone ? (
            <>
              {" "}({t.checkout.farmContact}: <span dir="ltr">{o.farm_phone}</span>)
            </>
          ) : null}
          <span className="block">{date(lang, o.created_at)} · {o.fulfilment === "delivery" ? t.product.delivery : t.product.pickup}</span>
        </p>
      </section>
      <p className="flex flex-wrap gap-3">
        <Link href="/marketplace" className={btn("primary")}>{t.checkout.backToMarket}</Link>
        {o.mine ? <Link href="/account/reservations" className={btn("outline")}>{t.account.reservations}</Link> : null}
      </p>
    </div>
  );
}
