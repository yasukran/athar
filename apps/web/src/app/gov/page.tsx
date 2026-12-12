import type { Metadata } from "next";
import { BarRow, btn, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Emirate } from "@/lib/types";

export const metadata: Metadata = { title: "Government dashboard" };

type Overview = Record<string, number>;
type ByEmirate = { emirate: Emirate; farms: number; verified: number; pending: number };
type ByRegion = { emirate: Emirate; region_en: string | null; region_ar: string | null; category_id: string; listings: number; available_kg: number; surplus_declared_kg: number; surplus_remaining_kg: number };
type ByMonth = { month: string; listings: number; declared_kg: number; reserved_kg: number; completed_kg: number; unsold_kg: number };

export default async function GovOverviewPage() {
  await requireRole("gov_admin", "/gov");
  const { t, lang } = await getDict();
  const supabase = await db();
  // Every figure below is computed in the database from live rows; the
  // functions refuse to run for anyone who is not a government account.
  const [overview, byEmirate, byRegion, byMonth, canExport, { categories }] = await Promise.all([
    supabase!.rpc("gov_overview"),
    supabase!.rpc("gov_farms_by_emirate"),
    supabase!.rpc("gov_supply_by_region"),
    supabase!.rpc("gov_surplus_by_month"),
    supabase!.rpc("gov_can", { p_permission: "export" }),
    getReference(),
  ]);
  const o = (overview.data ?? {}) as Overview;
  const emirates = (byEmirate.data ?? []) as ByEmirate[];
  const regions = (byRegion.data ?? []) as ByRegion[];
  const months = (byMonth.data ?? []) as ByMonth[];
  const n = (v: unknown, digits = 0) => num(lang, Number(v ?? 0), digits);
  const maxFarms = Math.max(0, ...emirates.map((e) => Number(e.farms)));
  const categoryName = new Map(categories.map((c) => [c.id, pick(lang, c.name_en, c.name_ar)]));
  const monthLabel = (iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
  const cell = "px-3 py-2 text-start";
  const numCell = "px-3 py-2 text-end tabular-nums";

  return (
    <>
      <PageHeader title={t.gov.overview} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t.gov.kFarms} value={n(o.farms_total)} />
        <Stat label={t.gov.kVerified} value={n(o.farms_verified)} tone="green" />
        <Stat label={t.gov.kPending} value={n(o.farms_pending)} tone="terra" />
        <Stat label={t.gov.kEmirates} value={n(o.emirates_participating)} />
        <Stat label={t.gov.kListings} value={n(o.listings_active)} />
        <Stat label={t.gov.kAvailable} value={n(o.available_kg, 1)} />
        <Stat label={t.gov.kReservations} value={n(o.reservations_total)} />
        <Stat label={t.gov.kCompleted} value={n(o.reservations_completed)} tone="green" />
      </div>

      <section className="mt-12">
        <h2 className="mb-4 text-2xl">{t.gov.surplusTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label={t.gov.sListings} value={n(o.surplus_listings)} />
          <Stat label={t.gov.sDeclared} value={n(o.surplus_declared_kg, 1)} tone="terra" />
          <Stat label={t.gov.sReserved} value={n(o.surplus_reserved_kg, 1)} />
          <Stat label={t.gov.sCompleted} value={n(o.surplus_completed_kg, 1)} tone="green" />
          <Stat label={t.gov.sUnsold} value={n(o.surplus_unsold_kg, 1)} />
        </div>
        <details className="mt-4 border border-line bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-semibold">{t.gov.method}</summary>
          <p className="mt-2 max-w-prose text-muted">{t.gov.methodBody}</p>
        </details>
      </section>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="mb-4 text-xl">{t.gov.byEmirate}</h2>
          {emirates.length === 0 ? (
            <Empty>{t.gov.noData}</Empty>
          ) : (
            <div className="grid gap-3 border border-line bg-surface p-4">
              {emirates.map((e) => (
                <BarRow key={e.emirate} label={t.emirates[e.emirate]} value={Number(e.farms)} max={maxFarms} display={`${n(e.verified)} / ${n(e.farms)}`} />
              ))}
              <p className="text-xs text-muted">{t.gov.kVerified} / {t.gov.kFarms}</p>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-4 text-xl">{t.gov.byMonth}</h2>
          {months.length === 0 ? (
            <Empty>{t.gov.noData}</Empty>
          ) : (
            <div className="overflow-x-auto border border-line bg-surface">
              <table className="w-full text-sm">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th className={cell}>{t.gov.month}</th>
                    <th className={numCell}>{t.gov.sDeclared}</th>
                    <th className={numCell}>{t.gov.sReserved}</th>
                    <th className={numCell}>{t.gov.sCompleted}</th>
                    <th className={numCell}>{t.gov.sUnsold}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {months.map((m) => (
                    <tr key={m.month}>
                      <td className={cell}>{monthLabel(m.month)}</td>
                      <td className={numCell}>{n(m.declared_kg, 1)}</td>
                      <td className={numCell}>{n(m.reserved_kg, 1)}</td>
                      <td className={numCell}>{n(m.completed_kg, 1)}</td>
                      <td className={numCell}>{n(m.unsold_kg, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="mt-12">
        <h2 className="mb-4 text-xl">{t.gov.byRegion}</h2>
        {regions.length === 0 ? (
          <Empty>{t.gov.noData}</Empty>
        ) : (
          <div className="overflow-x-auto border border-line bg-surface">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className={cell}>{t.market.emirate}</th>
                  <th className={cell}>{t.market.region}</th>
                  <th className={cell}>{t.market.category}</th>
                  <th className={numCell}>{t.gov.listings}</th>
                  <th className={numCell}>{t.gov.availableKg}</th>
                  <th className={numCell}>{t.gov.sDeclared}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {regions.map((r, i) => (
                  <tr key={i}>
                    <td className={cell}>{t.emirates[r.emirate]}</td>
                    <td className={cell}>{pick(lang, r.region_en, r.region_ar) || "-"}</td>
                    <td className={cell}>{categoryName.get(r.category_id) ?? r.category_id}</td>
                    <td className={numCell}>{n(r.listings)}</td>
                    <td className={numCell}>{n(r.available_kg, 1)}</td>
                    <td className={numCell}>{n(r.surplus_declared_kg, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-12 border border-line bg-surface p-6">
        <h2 className="text-xl">{t.gov.exportTitle}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted">{t.gov.exportBody}</p>
        {canExport.data === true ? (
          <div className="mt-4 flex flex-wrap gap-3">
            {/* File downloads from a route handler, so plain download links are correct here. */}
            <a href="/gov/export/supply" download className={btn("outline", "sm")}>{t.gov.exportSupply}</a>
            <a href="/gov/export/surplus" download className={btn("outline", "sm")}>{t.gov.exportSurplus}</a>
            <a href="/gov/export/farms" download className={btn("outline", "sm")}>{t.gov.exportFarms}</a>
          </div>
        ) : (
          <p className="mt-3 text-sm text-danger">{t.gov.noPermission}</p>
        )}
      </section>
    </>
  );
}
