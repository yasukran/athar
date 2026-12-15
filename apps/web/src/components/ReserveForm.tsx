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
};

export function ReserveForm(p: Props) {
  const { t, lang } = useI18n();
  const [source, setSource] = useState<"surplus" | "regular">(p.surplus ? "surplus" : "regular");
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">(p.offersPickup ? "pickup" : "delivery");
  const [quantity, setQuantity] = useState("1");
  const [payment, setPayment] = useState<"later" | "online">("later");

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
        <Field label={`${t.product.pickupAt} (${t.common.optional})`} htmlFor="pickup_at">
          <input id="pickup_at" name="pickup_at" type="datetime-local" className="field-input" />
        </Field>
      ) : (
        <Field label={t.product.address} htmlFor="address">
          <input id="address" name="address" required maxLength={300} className="field-input" autoComplete="street-address" />
        </Field>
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
      {p.guest ? <p className="text-xs text-muted">{t.checkout.guestNote}</p> : null}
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
