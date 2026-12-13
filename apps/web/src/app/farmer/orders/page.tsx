import type { Metadata } from "next";
import { setReservationStatus } from "@/app/actions/reservations";
import { RESERVATION_SELECT, ReservationCard, type ReservationView } from "@/components/ReservationCard";
import { btn, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { ReservationStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Orders" };

export default async function FarmerOrdersPage() {
  await requireRole("farmer", "/farmer/orders");
  const { t, lang } = await getDict();
  const farms = await myFarms();
  const supabase = await db();
  const ids = farms.map((f) => f.id);
  const { data } = ids.length
    ? await supabase!.from("reservations").select(RESERVATION_SELECT).in("farm_id", ids).order("created_at", { ascending: false }).limit(300)
    : { data: [] };
  const all = (data ?? []) as unknown as ReservationView[];
  const incoming = all.filter((r) => r.status === "pending");
  const progress = all.filter((r) => ["accepted", "preparing", "ready"].includes(r.status));
  const history = all.filter((r) => ["completed", "rejected", "cancelled"].includes(r.status));

  const driverOnly = farms.length > 0 && farms.every((f) => f.tier === "driver");

  const move = (id: string, status: ReservationStatus, label: string, variant: "primary" | "outline" | "danger" = "primary") => (
    <form action={setReservationStatus} key={status}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={btn(variant, "sm")}>{label}</button>
    </form>
  );
  // The next steps a farm may take from each status (the database enforces the same rules).
  const tierOf = new Map(farms.map((f) => [f.id, f.tier]));
  const actionsFor = (r: ReservationView) => {
    // Drivers only confirm delivery of orders that are ready.
    if (tierOf.get(r.farms?.id ?? "") === "driver") {
      return r.status === "ready" && r.fulfilment === "delivery" ? [move(r.id, "completed", t.farmer.markDelivered)] : null;
    }
    if (r.status === "pending") return [move(r.id, "accepted", t.farmer.accept), move(r.id, "rejected", t.farmer.reject, "danger")];
    if (r.status === "accepted") return [move(r.id, "preparing", t.farmer.markPreparing), move(r.id, "ready", t.farmer.markReady, "outline")];
    if (r.status === "preparing") return [move(r.id, "ready", t.farmer.markReady)];
    if (r.status === "ready") return [move(r.id, "completed", r.fulfilment === "delivery" ? t.farmer.markDelivered : t.farmer.markCompleted)];
    return null;
  };

  const group = (title: string, rows: ReservationView[]) => (
    <section className="mt-10 first:mt-0">
      <h2 className="mb-4 text-xl">{title}</h2>
      {rows.length === 0 ? (
        <Empty>{t.farmer.noOrders}</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => (
            <ReservationCard key={r.id} r={r} t={t} lang={lang} forFarm actions={actionsFor(r)} />
          ))}
        </div>
      )}
    </section>
  );

  return (
    <>
      <PageHeader title={t.farmer.orders} />
      {driverOnly ? null : group(t.farmer.incoming, incoming)}
      {group(t.farmer.inProgress, progress)}
      {group(t.farmer.history, history)}
    </>
  );
}
