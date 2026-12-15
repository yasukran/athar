import type { Metadata } from "next";
import Link from "next/link";
import { FarmMapLazy } from "@/components/client";
import { BarRow, btn, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fill, num, pick } from "@/lib/format";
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
  const [overview, byEmirate, byRegion, byMonth, canExport, { categories }, farmRows] = await Promise.all([
    supabase!.rpc("gov_overview"),
    supabase!.rpc("gov_farms_by_emirate"),
    supabase!.rpc("gov_supply_by_region"),
    supabase!.rpc("gov_surplus_by_month"),
    supabase!.rpc("gov_can", { p_permission: "export" }),
    getReference(),
    supabase!.from("farms").select("id, name_en, name_ar, emirate, farm_type, latitude, longitude").eq("status", "verified").is("deleted_at", null).not("latitude", "is", null).limit(1000),
  ]);
  type MapRow = { id: string; name_en: string | null; name_ar: string | null; emirate: Emirate; farm_type: keyof typeof t.farmTypes; latitude: number; longitude: number };
  const onMap = ((farmRows.data ?? []) as MapRow[]).map((f) => ({
    id: f.id,
    name: pick(lang, f.name_en, f.name_ar),
    place: t.emirates[f.emirate],
    lat: Number(f.latitude),
    lng: Number(f.longitude),
    listings: t.farmTypes[f.farm_type],
  }));
  const o = (overview.data ?? {}) as Overview;
  const emirates = (byEmirate.data ?? []) as ByEmirate[];
  const regions = (byRegion.data ?? []) as ByRegion[];
  const months = (byMonth.data ?? []) as ByMonth[];
  const n = (v: unknown, digits = 0) => num(lang, Number(v ?? 0), digits);
  const maxFarms = Math.max(0, ...emirates.map((e) => Number(e.farms)));
  const categoryName = new Map(categories.map((c) => [c.id, pick(lang, c.name_en, c.name_ar)]));
  const monthLabel = (iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
  // Supply rolled up by category and by region, for the two bar charts.
  const byCategory = new Map<string, number>();
  const byPlace = new Map<string, number>();
  for (const r of regions) {
    byCategory.set(r.category_id, (byCategory.get(r.category_id) ?? 0) + Number(r.available_kg));
    const place = `${pick(lang, r.region_en, r.region_ar) || t.emirates[r.emirate]}`;
    byPlace.set(place, (byPlace.get(place) ?? 0) + Number(r.available_kg));
  }
  const catRows = [...byCategory.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const placeRows = [...byPlace.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const share = (part: unknown, whole: unknown) => (Number(whole) > 0 ? Math.round((Number(part) / Number(whole)) * 100) : 0);
  const declared = Number(o.surplus_declared_kg ?? 0);
  const flow = [
    { label: t.gov.sCompleted, kg: Number(o.surplus_completed_kg ?? 0), cls: "bg-primary" },
    { label: t.gov.sReserved, kg: Math.max(0, Number(o.surplus_reserved_kg ?? 0) - Number(o.surplus_completed_kg ?? 0)), cls: "bg-gold" },
    { label: t.gov.sUnsold, kg: Number(o.surplus_unsold_kg ?? 0), cls: "bg-terra" },
  ];
  const ring = (pct: number, label: string) => (
    <div className="flex items-center gap-4 rounded-[16px] bg-surface p-5">
      <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--primary) ${pct * 3.6}deg, var(--surface-2) 0)` }}>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-surface font-display text-lg font-bold tabular-nums">{n(pct)}%</span>
      </span>
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
  const cell = "px-3 py-2 text-start";
  const numCell = "px-3 py-2 text-end tabular-nums";

  return (
    <>
      <PageHeader title={t.gov.overview} />
      <div className="mb-5 grid gap-4 lg:grid-cols-[1fr_1fr_1.4fr]">
        {ring(share(o.farms_verified, o.farms_total), t.dash.govVerifiedShare)}
        {ring(share(o.reservations_completed, o.reservations_total), t.dash.govFulfil)}
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-[16px] p-5 ${Number(o.farms_pending) > 0 ? "bg-terra-soft" : "bg-olive-soft"}`}>
          <p className="font-semibold">{Number(o.farms_pending) > 0 ? fill(t.dash.govQueue, { n: n(o.farms_pending) }) : t.dash.govNoQueue}</p>
          <Link href="/gov/farms" className={btn("primary", "sm")}>{t.dash.govQueueCta}</Link>
        </div>
      </div>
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

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="rounded-[16px] border border-line p-5">
          <h2 className="mb-4 text-xl">{t.dash.govByCategory}</h2>
          <div className="grid gap-3">
            {catRows.length === 0 ? <p className="text-sm text-muted">{t.gov.noData}</p> : null}
            {catRows.map(([id, kg]) => (
              <BarRow key={id} label={categoryName.get(id) ?? id} value={kg} max={catRows[0][1]} display={n(kg)} />
            ))}
          </div>
        </section>
        <section className="rounded-[16px] border border-line p-5">
          <h2 className="mb-4 text-xl">{t.dash.govTopRegions}</h2>
          <div className="grid gap-3">
            {placeRows.length === 0 ? <p className="text-sm text-muted">{t.gov.noData}</p> : null}
            {placeRows.map(([place, kg]) => (
              <BarRow key={place} label={place} value={kg} max={placeRows[0][1]} display={n(kg)} tone="terra" />
            ))}
          </div>
        </section>
      </div>

      {onMap.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-4 text-xl">{t.dash.govMap}</h2>
          <FarmMapLazy farms={onMap} openLabel={t.farm.open} className="relative z-0 h-[24rem] w-full rounded-[16px] border border-line" />
        </section>
      ) : null}

      <section className="mt-12">
        <h2 className="mb-4 text-2xl">{t.gov.surplusTitle}</h2>
        {declared > 0 ? (
          <div className="mb-5 rounded-[16px] border border-line p-5">
            <h3 className="font-bold">{t.dash.govFlow}</h3>
            <div className="mt-3 flex h-5 overflow-hidden rounded-full bg-surface-2">
              {flow.map((f) => (
                <span key={f.label} className={f.cls} style={{ width: `${(f.kg / declared) * 100}%` }} title={`${f.label}: ${n(f.kg, 1)}`} />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {flow.map((f) => (
                <li key={f.label} className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-full ${f.cls}`} />
                  {f.label}: <span className="font-semibold tabular-nums">{n(f.kg, 1)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">{t.dash.govFlowNote}</p>
          </div>
        ) : null}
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
