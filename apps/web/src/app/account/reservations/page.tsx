import type { Metadata } from "next";
import { setReservationStatus } from "@/app/actions/reservations";
import { RESERVATION_SELECT, ReservationCard, type ReservationView } from "@/components/ReservationCard";
import { btn, Empty, Notice, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { fill } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My reservations" };
const ACTIVE = ["pending", "accepted", "preparing", "ready"];

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const session = await requireUser("/account/reservations");
  const { ok } = await searchParams;
  const { t, lang } = await getDict();
  const supabase = await db();
  const { data } = await supabase!
    .from("reservations")
    .select(RESERVATION_SELECT)
    .eq("customer_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const all = (data ?? []) as unknown as ReservationView[];
  const active = all.filter((r) => ACTIVE.includes(r.status));
  const past = all.filter((r) => !ACTIVE.includes(r.status));

  return (
    <>
      <PageHeader title={t.account.reservations} />
      {typeof ok === "string" && /^ATH-[0-9A-Z-]+$/.test(ok) ? (
        <div className="mb-6">
          <Notice tone="success">{fill(t.product.reserved, { reference: ok })}</Notice>
        </div>
      ) : null}
      {all.length === 0 ? <Empty>{t.account.noReservations}</Empty> : null}
      {active.length > 0 ? (
        <section>
          <h2 className="mb-4 text-xl">{t.account.active}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {active.map((r) => (
              <ReservationCard
                key={r.id}
                r={r}
                t={t}
                lang={lang}
                actions={
                  r.status === "pending" || r.status === "accepted" ? (
                    <form action={setReservationStatus}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="status" value="cancelled" />
                      <button type="submit" className={btn("danger", "sm")}>{t.account.cancelRes}</button>
                    </form>
                  ) : null
                }
              />
            ))}
          </div>
        </section>
      ) : null}
      {past.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-4 text-xl">{t.account.past}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {past.map((r) => (
              <ReservationCard key={r.id} r={r} t={t} lang={lang} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
