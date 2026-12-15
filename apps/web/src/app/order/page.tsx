import type { Metadata } from "next";
import { findOrder } from "@/app/actions/reservations";
import { btn, Field, Notice } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "Track an order" };

export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ missing?: string }> }) {
  const { t } = await getDict();
  const missing = (await searchParams).missing === "1";
  return (
    <div className="mx-auto grid max-w-md gap-5">
      <h1 className="text-4xl">{t.checkout.track}</h1>
      <p className="text-muted">{t.checkout.trackBody}</p>
      {missing ? <Notice tone="error">{t.checkout.notFound}</Notice> : null}
      <form action={findOrder} className="grid gap-4">
        <Field label={t.checkout.reference} htmlFor="reference">
          <input id="reference" name="reference" required className="field-input" dir="ltr" placeholder="ATH-261215-1A2B3C4D" />
        </Field>
        <button type="submit" className={`${btn("primary")} w-fit`}>{t.checkout.find}</button>
      </form>
    </div>
  );
}
