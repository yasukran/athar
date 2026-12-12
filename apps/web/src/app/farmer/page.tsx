import type { Metadata } from "next";
import Link from "next/link";
import { Badge, btn, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { FarmStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Farmer portal" };

export default async function FarmerHome() {
  await requireRole("farmer", "/farmer");
  const { t, lang } = await getDict();
  const farms = await myFarms();
  const supabase = await db();
  const ids = farms.map((f) => f.id);

  // Sales figures are computed from this farmer's own reservation rows.
  let completed = 0;
  let value = 0;
  let open = 0;
  if (ids.length > 0) {
    const { data } = await supabase!.from("reservations").select("status, total_aed").in("farm_id", ids).limit(5000);
    for (const r of data ?? []) {
      if (r.status === "completed") {
        completed += 1;
        value += Number(r.total_aed);
      } else if (["pending", "accepted", "preparing", "ready"].includes(r.status)) open += 1;
    }
  }

  return (
    <>
      <PageHeader
        title={t.farmer.title}
        actions={<Link href="/farmer/farms/new" className={btn("primary", "sm")}>{t.farmer.newFarm}</Link>}
      />
      <section>
        <h2 className="mb-4 text-xl">{t.farmer.salesTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label={t.farmer.salesOpen} value={num(lang, open, 0)} tone="terra" />
          <Stat label={t.farmer.salesCompleted} value={num(lang, completed, 0)} tone="green" />
          <Stat label={t.farmer.salesValue} value={money(lang, value)} />
        </div>
      </section>
      <section className="mt-10">
        <h2 className="mb-4 text-xl">{t.farmer.myFarms}</h2>
        {farms.length === 0 ? (
          <Empty>{t.farmer.noFarms}</Empty>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {farms.map((f) => {
              const status = f.status as FarmStatus;
              return (
                <li key={f.id} className="grid gap-2 border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">{pick(lang, f.name_en, f.name_ar)}</h3>
                    <Badge tone={status === "verified" ? "green" : status === "pending" ? "terra" : status === "draft" ? "neutral" : "danger"}>
                      {t.farmStatus[status]}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted">{t.farmer.statusHelp[status]}</p>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/farmer/farms/${f.id}`} className={btn("outline", "sm")}>{t.farmer.editFarm}</Link>
                    {status === "verified" ? <Link href={`/farms/${f.id}`} className={btn("quiet", "sm")}>{t.farm.open}</Link> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
