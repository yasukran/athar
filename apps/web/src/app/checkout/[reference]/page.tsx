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
          <div className="grid gap-4">
            <p className="text-sm font-semibold">{lang === "ar" ? "الدفع بالبطاقة (تجريبي)" : "Card payment (demo)"}</p>
            <div className="relative grid gap-6 overflow-hidden rounded-[18px] bg-ink p-5 text-bg shadow-lg">
              <span className="flex items-center justify-between text-xs font-bold tracking-wide"><span>ATHAR PAY</span><span className="rounded bg-terra px-2 py-0.5 text-white">TEST CARD</span></span>
              <span className="font-mono text-xl tracking-[0.18em] sm:text-2xl" dir="ltr">4242 4242 4242 4242</span>
              <span className="flex justify-between text-xs" dir="ltr"><span>DEMO CUSTOMER</span><span>12 / 30</span></span>
            </div>
            <label className="grid gap-1 text-sm font-semibold">{lang === "ar" ? "رقم البطاقة" : "Card number"}
              <input readOnly value="4242 4242 4242 4242" dir="ltr" className="field-input cursor-not-allowed bg-surface-2 font-mono" aria-describedby="demo-card-note" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-semibold">{lang === "ar" ? "تاريخ الانتهاء" : "Expiry"}
                <input readOnly value="12 / 30" dir="ltr" className="field-input cursor-not-allowed bg-surface-2 font-mono" />
              </label>
              <label className="grid gap-1 text-sm font-semibold">CVC
                <input readOnly value="123" dir="ltr" className="field-input cursor-not-allowed bg-surface-2 font-mono" />
              </label>
            </div>
            <p id="demo-card-note" className="text-xs text-muted">{lang === "ar" ? "هذه بطاقة اختبار ثابتة. الحقول مقفلة ولا يمكن إدخال بطاقة حقيقية، ولا يتم خصم أي مبلغ." : "This is a fixed test card. The fields are locked, a real card cannot be entered, and no money is taken."}</p>
          </div>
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
