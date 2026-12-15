import type { Metadata } from "next";
import Link from "next/link";
import { OwnerDashboard } from "@/components/OwnerDashboard";
import { Badge, btn, Empty, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import type { FarmStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Farmer portal" };

export default async function FarmerHome() {
  await requireRole("farmer", "/farmer");
  const { t, lang } = await getDict();
  const farms = await myFarms();
  const owned = farms.filter((f) => f.tier === "owner");
  const isOwner = farms.length === 0 || owned.length > 0;

  return (
    <>
      <PageHeader
        title={t.farmer.title}
        actions={isOwner ? <Link href="/farmer/farms/new" className={btn("primary", "sm")}>{t.farmer.newFarm}</Link> : null}
      />

      {!isOwner ? (
        <div className="mb-8">
          <Notice>{farms.some((f) => f.tier === "worker") ? t.farmer.workerHome : t.farmer.driverHome}</Notice>
        </div>
      ) : null}

      {owned.length > 0 ? <OwnerDashboard farms={owned} t={t} lang={lang} /> : null}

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
                  <p className="text-sm">
                    <span className="text-muted">{t.farmer.yourTier}:</span> <span className="font-semibold">{t.farmer.tiers[f.tier]}</span>
                  </p>
                  <p className="text-sm text-muted">{f.tier === "owner" ? t.farmer.statusHelp[status] : t.farmer.tierHelp[f.tier]}</p>
                  <div className="flex flex-wrap gap-2">
                    {f.tier === "owner" ? <Link href={`/farmer/farms/${f.id}`} className={btn("outline", "sm")}>{t.farmer.editFarm}</Link> : null}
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
