import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { payDemo } from "@/app/actions/reservations";
import { Notice } from "@/components/ui";
import { fill, money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { orderByReference } from "@/lib/orders";

export const metadata: Metadata = { title: "Checkout (demo)" };

/**
 * A simulated checkout. It never asks for card details and calls no payment
 * provider: confirming only flags the order as "demo paid".
 */
export default async function CheckoutPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const { t, lang } = await getDict();
  const o = await orderByReference(reference);
  if (!o) notFound();
  if (o.payment_status === "demo_paid" || o.status !== "pending") redirect(`/order/${encodeURIComponent(o.reference)}`);
  const amount = money(lang, o.total_aed);
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <h1 className="text-4xl">{t.checkout.title}</h1>
      <Notice>{t.checkout.demoBanner}</Notice>
      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <form action={payDemo} className="card grid gap-5 p-6">
          <input type="hidden" name="reference" value={o.reference} />
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-semibold">{t.checkout.method}</legend>
            {[t.checkout.demoCard, t.checkout.demoWallet].map((label, i) => (
              <label key={label} className="flex cursor-pointer items-center gap-3 rounded-[12px] border border-line px-4 py-3 has-[:checked]:border-primary has-[:checked]:bg-olive-soft">
                <input type="radio" name="method" defaultChecked={i === 0} />
                <span className="grid h-8 w-12 place-items-center rounded-md bg-ink text-[0.6rem] font-bold tracking-wide text-bg">DEMO</span>
                <span className="font-semibold">{label}</span>
              </label>
            ))}
          </fieldset>
          <button type="submit" className="rounded-[12px] bg-primary px-5 py-3.5 text-lg font-bold text-primary-ink hover:opacity-90 active:scale-[0.99]">
            {fill(t.checkout.pay, { amount })}
          </button>
          <Link href={`/order/${encodeURIComponent(o.reference)}?new=1`} className="text-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink">
            {t.checkout.skip}
          </Link>
        </form>
        <aside className="h-fit rounded-[16px] bg-surface p-5">
          <p className="text-sm text-muted">{t.checkout.order}</p>
          <p className="font-semibold tabular-nums" dir="ltr">{o.reference}</p>
          <p className="mt-1 text-sm">{pick(lang, o.farm_name_en, o.farm_name_ar)}</p>
          <ul className="mt-4 grid gap-2 border-t border-line pt-4 text-sm">
            {o.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-3">
                <span>
                  {pick(lang, i.name_en, i.name_ar)} <span className="text-muted">× {num(lang, i.quantity)} {t.units[i.unit]}</span>
                </span>
                <span className="tabular-nums">{money(lang, Number(i.quantity) * Number(i.unit_price_aed))}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-sm text-muted">{t.checkout.amount}</span>
            <span className="font-display text-3xl font-bold tabular-nums">
              {amount} <span className="text-sm font-normal text-muted">{t.common.aed}</span>
            </span>
          </p>
        </aside>
      </div>
    </div>
  );
}
