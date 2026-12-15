import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { date, money, num, pick } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import type { Lang, ReservationStatus, Unit } from "@/lib/types";

export type ReservationView = {
  id: string;
  reference: string;
  status: ReservationStatus;
  fulfilment: "pickup" | "delivery";
  pickup_at: string | null;
  delivery_address: string | null;
  customer_name: string;
  customer_phone: string;
  customer_note: string | null;
  total_aed: number;
  payment_status?: "unpaid" | "demo_paid";
  created_at: string;
  farms: { id: string; name_en: string | null; name_ar: string | null } | null;
  reservation_items: { id: string; product_name_en: string | null; product_name_ar: string | null; unit: Unit; quantity: number; unit_price_aed: number; surplus_listing_id: string | null }[];
};

export const RESERVATION_SELECT =
  "id, reference, status, fulfilment, pickup_at, delivery_address, customer_name, customer_phone, customer_note, total_aed, payment_status, created_at, farms(id, name_en, name_ar), reservation_items(id, product_name_en, product_name_ar, unit, quantity, unit_price_aed, surplus_listing_id)";

const tone = (s: ReservationStatus) =>
  s === "completed" || s === "ready" || s === "accepted" ? "green" : s === "rejected" || s === "cancelled" ? "danger" : "terra";

/** One reservation, shown to the customer or (with contact details) to the farm. */
export function ReservationCard({ r, t, lang, forFarm = false, actions }: { r: ReservationView; t: Dict; lang: Lang; forFarm?: boolean; actions?: ReactNode }) {
  return (
    <article className="grid gap-3 border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold tabular-nums" dir="ltr">{r.reference}</p>
        <span className="flex flex-wrap gap-1.5">
          <Badge tone={r.payment_status === "demo_paid" ? "green" : "neutral"}>{r.payment_status === "demo_paid" ? t.checkout.paidBadge : t.checkout.unpaidBadge}</Badge>
          <Badge tone={tone(r.status)}>{t.resStatus[r.status]}</Badge>
        </span>
      </div>
      <p className="text-sm text-muted">
        {forFarm ? (
          <>
            {t.farmer.customer}: <span className="text-ink">{r.customer_name}</span> · <span dir="ltr">{r.customer_phone}</span>
          </>
        ) : (
          pick(lang, r.farms?.name_en, r.farms?.name_ar)
        )}
        <br />
        {t.account.placed}: {date(lang, r.created_at, true)}
        <br />
        {r.fulfilment === "pickup" ? t.product.pickup : t.product.delivery}
        {r.pickup_at ? ` · ${date(lang, r.pickup_at, true)}` : ""}
        {forFarm && r.delivery_address ? ` · ${r.delivery_address}` : ""}
      </p>
      <ul className="grid gap-1 text-sm">
        {r.reservation_items.map((i) => (
          <li key={i.id} className="flex flex-wrap justify-between gap-2">
            <span>
              {pick(lang, i.product_name_en, i.product_name_ar)} {i.surplus_listing_id ? <Badge tone="terra">{t.market.surplusBadge}</Badge> : null}
            </span>
            <span className="tabular-nums text-muted">
              {num(lang, i.quantity)} {t.units[i.unit]} × {money(lang, i.unit_price_aed)}
            </span>
          </li>
        ))}
      </ul>
      {forFarm && r.customer_note ? <p className="border-s-2 border-line ps-3 text-sm text-muted">{r.customer_note}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-sm">
          {t.account.total}: <span className="font-semibold tabular-nums">{money(lang, r.total_aed)} {t.common.aed}</span>
        </p>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </article>
  );
}
