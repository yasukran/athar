"use client";
import { useState } from "react";
import { createReservation } from "@/app/actions/reservations";
import { ActionForm } from "@/components/ActionForm";
import { useI18n } from "@/components/I18nProvider";
import { Field } from "@/components/ui";
import { fill, money, num } from "@/lib/format";
import type { Unit } from "@/lib/types";

type Props = {
  productId: string;
  farmId: string;
  unit: Unit;
  regular: { price: number; stock: number } | null;
  surplus: { id: string; price: number; stock: number } | null;
  offersPickup: boolean;
  offersDelivery: boolean;
  defaultName: string;
  defaultPhone: string;
  guest?: boolean;
  slots: { slot: string; remaining: number }[];
};

export function ReserveForm(p: Props) {
  const { t, lang } = useI18n();
  const [source, setSource] = useState<"surplus" | "regular">(p.surplus ? "surplus" : "regular");
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">(p.offersPickup ? "pickup" : "delivery");
  const [quantity, setQuantity] = useState("1");
  const [payment, setPayment] = useState<"later" | "online">("later");
  // Slots grouped by UAE calendar day, so the customer picks a day and then a time.
  const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date(iso));
  const days = [...new Set(p.slots.map((s) => dayKey(s.slot)))];
  const [day, setDay] = useState(days[0] ?? "");
  const [slot, setSlot] = useState("");
  const locale = lang === "ar" ? "ar-AE" : "en-AE";

  const active = source === "surplus" && p.surplus ? p.surplus : p.regular!;
  const whole = ["box", "bunch", "piece", "jar"].includes(p.unit);
  const total = (Number(quantity) || 0) * active.price;
  const unit = t.units[p.unit];

  return (
    <ActionForm action={createReservation} submitLabel={t.product.submit}>
      <input type="hidden" name="product_id" value={p.productId} />
      <input type="hidden" name="farm_id" value={p.farmId} />
      <input type="hidden" name="surplus_listing_id" value={source === "surplus" && p.surplus ? p.surplus.id : ""} />

      {p.surplus && p.regular ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">{t.product.stock}</legend>
          {(["surplus", "regular"] as const).map((s) => {
            const o = s === "surplus" ? p.surplus! : p.regular!;
            return (
              <label key={s} className="flex items-center gap-2 text-sm">
                <input type="radio" name="source" checked={source === s} onChange={() => setSource(s)} />
                {s === "surplus" ? t.product.surplusStock : t.product.regularStock}: {money(lang, o.price)} {t.common.aed} ·{" "}
                {fill(t.market.available, { n: num(lang, o.stock), unit })}
              </label>
            );
          })}
        </fieldset>
      ) : null}

      <Field label={`${t.product.quantity} (${unit})`} htmlFor="quantity">
        <input
          id="quantity"
          name="quantity"
          type="number"
          required
          min={whole ? 1 : 0.25}
          step={whole ? 1 : 0.25}
          max={active.stock}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="field-input"
        />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">{t.product.fulfilment}</legend>
        {p.offersPickup ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="fulfilment" value="pickup" checked={fulfilment === "pickup"} onChange={() => setFulfilment("pickup")} />
            {t.product.pickup}
          </label>
        ) : null}
        {p.offersDelivery ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="fulfilment" value="delivery" checked={fulfilment === "delivery"} onChange={() => setFulfilment("delivery")} />
            {t.product.delivery}
          </label>
        ) : null}
      </fieldset>

      {fulfilment === "pickup" ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">{t.pickup.slot}</legend>
          <input type="hidden" name="pickup_slot" value={slot} />
          {days.length === 0 ? (
            <p className="text-sm text-terra">{t.pickup.noSlots}</p>
          ) : (
            <>
              <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                {days.map((d) => (
                  <button key={d} type="button" aria-pressed={day === d} onClick={() => { setDay(d); setSlot(""); }} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${day === d ? "bg-primary text-primary-ink" : "bg-surface-2 hover:bg-olive-soft"}`}>
                    {new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d))}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {p.slots.filter((s) => dayKey(s.slot) === day).map((s) => (
                  <button key={s.slot} type="button" aria-pressed={slot === s.slot} onClick={() => setSlot(s.slot)} className={`rounded-[10px] border px-2 py-2 text-sm tabular-nums ${slot === s.slot ? "border-primary bg-olive-soft font-bold" : "border-line hover:border-primary"}`}>
                    {new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dubai" }).format(new Date(s.slot))}
                    {s.remaining <= 2 ? <span className="block text-[0.65rem] font-normal text-terra">{t.pickup.left.replace("{n}", String(s.remaining))}</span> : null}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">{slot ? "" : t.pickup.slotHelp}</p>
            </>
          )}
        </fieldset>
      ) : (
        <div className="grid gap-3">
          <p className="rounded-[10px] bg-olive-soft px-3 py-2 text-sm font-semibold">{lang === "ar" ? "التوصيل متاح إلى جميع إمارات الدولة" : "Delivery is available to every emirate in the UAE"}</p>
          <Field label={lang === "ar" ? "الإمارة" : "Emirate"} htmlFor="delivery_emirate">
            <select id="delivery_emirate" name="delivery_emirate" required className="field-input" defaultValue="">
              <option value="" disabled>{lang === "ar" ? "اختر الإمارة" : "Choose an emirate"}</option>
              {(Object.keys(t.emirates) as (keyof typeof t.emirates)[]).map((e) => <option key={e} value={t.emirates[e]}>{t.emirates[e]}</option>)}
            </select>
          </Field>
          <Field label={t.product.address} htmlFor="address">
            <input id="address" name="address" required maxLength={260} className="field-input" autoComplete="street-address" />
          </Field>
        </div>
      )}

      <Field label={t.product.name} htmlFor="name">
        <input id="name" name="name" required minLength={2} maxLength={120} defaultValue={p.defaultName} className="field-input" autoComplete="name" />
      </Field>
      <Field label={t.product.phone} htmlFor="phone" hint={t.product.phoneHint}>
        <input id="phone" name="phone" type="tel" required defaultValue={p.defaultPhone} className="field-input" dir="ltr" autoComplete="tel" />
      </Field>
      <Field label={`${t.product.note} (${t.common.optional})`} htmlFor="note">
        <textarea id="note" name="note" maxLength={500} rows={2} className="field-input" />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">{t.checkout.payHow}</legend>
        {(["later", "online"] as const).map((m) => (
          <label key={m} className={`flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2 text-sm ${payment === m ? "border-primary bg-olive-soft" : "border-line"}`}>
            <input type="radio" name="payment" value={m} checked={payment === m} onChange={() => setPayment(m)} />
            {m === "later" ? t.checkout.payLater : t.checkout.payOnline}
          </label>
        ))}
      </fieldset>
      <p className="flex items-baseline justify-between border-t border-line pt-3">
        <span className="text-sm text-muted">{t.account.total}</span>
        <span className="font-display text-2xl font-semibold tabular-nums">
          {money(lang, total)} <span className="text-sm font-normal text-muted">{t.common.aed}</span>
        </span>
      </p>
      <p className="text-xs text-muted">{t.product.noPayment}</p>
    </ActionForm>
  );
}
