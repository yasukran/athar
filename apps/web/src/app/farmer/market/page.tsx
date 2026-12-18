import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { reportPrice } from "@/app/actions/market";
import { ActionForm } from "@/components/ActionForm";
import { PriceResult } from "@/components/PriceResult";
import { TransportCompare } from "@/components/TransportCompare";
import { Badge, btn, Empty, Field, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fill, isoDay, money, nowMs, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { byEmirate, marketProducts, marketSources, matchProduct, median, monthlySeries, observationsFor, PRICING, recommend, situation, supplyDemand } from "@/lib/market";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import { EMIRATES, type Emirate, type Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Market Intelligence" };

type Listing = { id: string; name_en: string | null; name_ar: string | null; unit: Unit; price_aed: number; quantity_available: number; farm_id: string };

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireRole("farmer", "/farmer/market");
  const { t, lang } = await getDict();
  const supabase = (await db())!;
  const now = nowMs();
  const [products, sd, sources, farms] = await Promise.all([marketProducts(), supplyDemand(), marketSources(), myFarms(["owner", "worker"])]);
  const farmIds = farms.map((f) => f.id);
  const [{ data: listingRows }, { data: farmRows }] = await Promise.all([
    farmIds.length > 0
      ? supabase.from("products").select("id, name_en, name_ar, unit, price_aed, quantity_available, farm_id").in("farm_id", farmIds).eq("status", "active").is("deleted_at", null).limit(200)
      : Promise.resolve({ data: [] }),
    farmIds.length > 0 ? supabase.from("farms").select("id, emirate").in("id", farmIds) : Promise.resolve({ data: [] }),
  ]);
  const listings = (listingRows ?? []) as Listing[];
  const emirateOf = new Map(((farmRows ?? []) as { id: string; emirate: Emirate }[]).map((f) => [f.id, f.emirate]));
  const home = (farmRows ?? [])[0] ? ((farmRows ?? [])[0] as { emirate: Emirate }).emirate : null;

  if (products.length === 0) {
    return (
      <>
        <PageHeader title={t.mi.title} />
        <Empty>{t.mi.noData}</Empty>
      </>
    );
  }
  const key = (await searchParams).p;
  // Open on a product the farmer actually sells when there is one.
  const mineFirst = listings.map((l) => matchProduct(`${l.name_en ?? ""} ${l.name_ar ?? ""}`, products)).find(Boolean);
  const product = products.find((p) => p.key === key) ?? mineFirst ?? products[0];
  const obs = await observationsFor(product.key);
  const sdOf = (k: string) => sd.find((s) => s.product_key === k) ?? null;
  const rec = recommend(product, obs, sdOf(product.key), { unit: product.unit, emirate: home }, now);
  const regional = byEmirate(obs, product.unit, now);
  const series = monthlySeries(obs, product.unit);
  const current = obs.filter((o) => o.unit === product.unit && o.market_type === "wholesale" && (now - new Date(o.observed_on).getTime()) / 86400000 <= PRICING.freshDays);
  const prices = current.map((o) => Number(o.price_aed));
  const anyDemo = obs.some((o) => o.data_class === "demo");
  const real = obs.filter((o) => o.data_class !== "demo" && (now - new Date(o.observed_on).getTime()) / 86400000 <= PRICING.recentDays);

  // Supply and demand for every product with some activity on Athar.
  const active = sd.filter((s) => Number(s.listed_qty) > 0 || Number(s.ordered_qty_30d) > 0 || Number(s.bulk_qty) > 0);
  const demandMedian = median(active.map((s) => Number(s.ordered_qty_30d) + Number(s.bulk_qty)).filter((v) => v > 0));
  const situations = active
    .map((s) => ({ s, p: products.find((x) => x.key === s.product_key)!, ...situation(s, demandMedian) }))
    .filter((x) => x.p)
    .sort((a, b) => b.demand - a.demand);

  // The farmer's own listings against the reference, one engine run per matched listing.
  const matched = listings.map((l) => ({ l, p: matchProduct(`${l.name_en ?? ""} ${l.name_ar ?? ""}`, products) })).filter((x) => x.p && x.p.unit === x.l.unit).slice(0, 8);
  const obsByKey = new Map<string, Awaited<ReturnType<typeof observationsFor>>>([[product.key, obs]]);
  await Promise.all([...new Set(matched.map((x) => x.p!.key))].filter((k) => !obsByKey.has(k)).map(async (k) => void obsByKey.set(k, await observationsFor(k))));
  const insights = matched
    .map(({ l, p }) => ({ l, r: recommend(p!, obsByKey.get(p!.key) ?? [], sdOf(p!.key), { unit: l.unit, emirate: emirateOf.get(l.farm_id) ?? null, quantity: l.quantity_available, proposed: l.price_aed }, now) }))
    .filter((x) => x.r.ok);

  const monthName = (m: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, m, 15)));
  const all = series.flatMap((y) => y.months.filter((m) => m !== null));
  const top = Math.max(...all.map((m) => m!.max), 1) * 1.08;
  const W = 720;
  const H = 240;
  const x = (m: number) => 40 + (m / 11) * (W - 60);
  const y = (v: number) => H - 28 - (v / top) * (H - 48);
  const latest = series[series.length - 1];
  const filled = latest ? latest.months.map((m, i) => ({ m, i })).filter((d) => d.m !== null) : [];
  const hiMonth = filled.length > 0 ? [...filled].sort((a, b) => b.m!.avg - a.m!.avg)[0] : null;
  const loMonth = filled.length > 0 ? [...filled].sort((a, b) => a.m!.avg - b.m!.avg)[0] : null;

  const panel = (title: string, note: string | null, children: ReactNode, id?: string) => (
    <section id={id} className="rounded-[16px] border border-line p-5 sm:p-6">
      <h2 className="text-2xl">{title}</h2>
      {note ? <p className="mt-1 max-w-prose text-sm text-muted">{note}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
  const quadTone = { hd_ls: "green", hd_hs: "neutral", ld_hs: "terra", ld_ls: "neutral" } as const;

  return (
    <>
      <PageHeader title={t.mi.title} lead={t.mi.lead} />
      {anyDemo ? <div className="mb-6"><Notice tone="error">{t.mi.demoBanner}</Notice></div> : null}

      <form className="mb-6 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-semibold">
          {t.mi.product}
          <select name="p" defaultValue={product.key} className="field-input min-w-56">
            {products.map((p) => <option key={p.key} value={p.key}>{pick(lang, p.name_en, p.name_ar)}</option>)}
          </select>
        </label>
        <button type="submit" className={btn("primary")}>{t.mi.show}</button>
      </form>

      <div className="grid gap-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          {panel(
            `${t.mi.overview}: ${pick(lang, product.name_en, product.name_ar)}`,
            null,
            prices.length === 0 ? (
              <Empty>{t.mi.noData}</Empty>
            ) : (
              <div className="grid gap-4">
                <div className="flex flex-wrap gap-1.5">
                  {[...new Set(current.map((o) => o.data_class))].map((c) => <Badge key={c} tone={c === "demo" ? "terra" : "green"}>{t.mi.classes[c]}</Badge>)}
                </div>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    [t.mi.reference, median(prices)],
                    [t.mi.low, Math.min(...prices)],
                    [t.mi.high, Math.max(...prices)],
                    [t.mi.average, prices.reduce((a, b) => a + b, 0) / prices.length],
                  ].map(([label, v]) => (
                    <div key={String(label)} className="rounded-[12px] bg-surface p-3">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="font-display text-2xl font-bold tabular-nums">{money(lang, Number(v))}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-xs text-muted">
                  {fill(t.mi.perUnit, { unit: t.units[product.unit] })}, wholesale. {fill(t.mi.observations, { n: num(lang, prices.length, 0) })}. {fill(t.mi.asOf, { date: current[0].observed_on })}
                </p>
              </div>
            ),
          )}
          {panel(t.mi.fair, t.mi.advisorLead, rec.ok ? <PriceResult r={rec} t={t} lang={lang} /> : <Empty>{t.mi.noData}</Empty>)}
        </div>

        {regional.length > 0
          ? panel(t.mi.compare, fill(t.mi.compareNote, { n: num(lang, PRICING.freshDays, 0) }), <TransportCompare rows={regional} home={home} unit={product.unit} />)
          : null}

        {all.length > 0
          ? panel(
              t.mi.seasonal,
              t.mi.seasonalNote,
              <>
                <div dir="ltr">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t.mi.seasonal}>
                  {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                    <g key={g}>
                      <line x1="40" x2={W - 20} y1={y(top * g)} y2={y(top * g)} stroke="var(--line)" strokeWidth="1" />
                      <text x="34" y={y(top * g) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{money(lang, top * g)}</text>
                    </g>
                  ))}
                  {Array.from({ length: 12 }, (_, m) => (
                    <text key={m} x={x(m)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{monthName(m)}</text>
                  ))}
                  {series.map((yr, yi) => {
                    const pts = yr.months.map((m, i) => ({ m, i })).filter((d) => d.m !== null);
                    if (pts.length === 0) return null;
                    const isLatest = yi === series.length - 1;
                    const band = `${pts.map((d) => `${x(d.i)},${y(d.m!.max)}`).join(" ")} ${[...pts].reverse().map((d) => `${x(d.i)},${y(d.m!.min)}`).join(" ")}`;
                    return (
                      <g key={yr.year}>
                        {isLatest ? <polygon points={band} fill="var(--primary)" opacity="0.12" /> : null}
                        <polyline points={pts.map((d) => `${x(d.i)},${y(d.m!.avg)}`).join(" ")} fill="none" stroke={isLatest ? "var(--primary)" : "var(--muted)"} strokeWidth={isLatest ? 3 : 2} strokeDasharray={isLatest ? undefined : "5 5"} strokeLinejoin="round" />
                        {pts.map((d) => (
                          <circle key={d.i} cx={x(d.i)} cy={y(d.m!.avg)} r={isLatest ? 4 : 3} fill={isLatest ? "var(--primary)" : "var(--muted)"}>
                            <title>{`${monthName(d.i)} ${yr.year}: ${money(lang, d.m!.avg)} (${money(lang, d.m!.min)} – ${money(lang, d.m!.max)})`}</title>
                          </circle>
                        ))}
                      </g>
                    );
                  })}
                </svg>
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  {series.map((yr, yi) => (
                    <li key={yr.year} className="flex items-center gap-2">
                      <span className={`h-0.5 w-6 ${yi === series.length - 1 ? "bg-primary" : "border-t-2 border-dashed border-muted"}`} />
                      {yr.year}
                    </li>
                  ))}
                  {hiMonth ? <li>{fill(t.mi.highestMonth, { month: monthName(hiMonth.i) })}</li> : null}
                  {loMonth ? <li>{fill(t.mi.lowestMonth, { month: monthName(loMonth.i) })}</li> : null}
                </ul>
              </>,
            )
          : null}

        {panel(
          t.mi.sd,
          t.mi.sdNote,
          situations.length === 0 ? (
            <Empty>{t.mi.noData}</Empty>
          ) : (
            <>
              <ul className="grid gap-3 md:grid-cols-2">
                {situations.map((x) => (
                  <li key={x.p.key} className="rounded-[12px] bg-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/farmer/market?p=${x.p.key}`} className="font-bold hover:text-primary">{pick(lang, x.p.name_en, x.p.name_ar)}</Link>
                      <Badge tone={quadTone[x.key]}>{t.mi.quad[x.key]}</Badge>
                    </div>
                    <p className="mt-2 text-sm tabular-nums">
                      {t.mi.listedQty}: <b>{num(lang, x.supply)}</b> · {t.mi.orderedQty}: <b>{num(lang, Number(x.s.ordered_qty_30d))}</b>
                      {Number(x.s.bulk_qty) > 0 ? <> · {t.mi.bulkQty}: <b>{num(lang, Number(x.s.bulk_qty))}</b></> : null} {t.units[x.p.unit]}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {x.change === null ? (Number(x.s.ordered_qty_30d) > 0 ? t.mi.newDemand : t.mi.steady) : x.change >= 10 ? fill(t.mi.up, { n: x.change > 300 ? `${num(lang, 300, 0)}+` : num(lang, x.change, 0) }) : x.change <= -10 ? fill(t.mi.down, { n: num(lang, -x.change, 0) }) : t.mi.steady}
                      . {t.mi.quadHelp[x.key]}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">{t.mi.moversNote}</p>
            </>
          ),
        )}

        {panel(
          t.mi.mine,
          null,
          insights.length === 0 ? (
            <Empty>{t.mi.mineNone}</Empty>
          ) : (
            <ul className="grid gap-2">
              {insights.map(({ l, r }) => {
                if (!r.ok || !r.position) return null;
                const tpl = r.position.where === "above" ? t.mi.mineAbove : r.position.where === "below" ? t.mi.mineBelow : t.mi.mineWithin;
                return (
                  <li key={l.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-[10px] px-4 py-3 text-sm ${r.position.where === "within" ? "bg-olive-soft" : "bg-terra-soft"}`}>
                    <span>{fill(tpl, { name: pick(lang, l.name_en, l.name_ar), price: money(lang, l.price_aed), fair: money(lang, r.fair), n: num(lang, Math.abs(r.position.pct), 0) })}</span>
                    <Link href={`/farmer/products/${l.id}`} className={btn("outline", "sm")}>{t.mi.advisor}</Link>
                  </li>
                );
              })}
            </ul>
          ),
        )}

        {panel(
          t.mi.reportTitle,
          t.mi.reportLead,
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <ActionForm action={reportPrice} submitLabel={t.mi.reportSend} successMessage={t.mi.reportThanks}>
              <input type="hidden" name="product_key" value={product.key} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.mi.reportMarket} htmlFor="market_name">
                  <input id="market_name" name="market_name" required minLength={2} maxLength={120} className="field-input" />
                </Field>
                <Field label={t.resources.emirate} htmlFor="emirate">
                  <select id="emirate" name="emirate" defaultValue={home ?? "AUH"} className="field-input">
                    {EMIRATES.map((e) => <option key={e} value={e}>{t.emirates[e]}</option>)}
                  </select>
                </Field>
                <Field label={t.mi.reportType} htmlFor="market_type">
                  <select id="market_type" name="market_type" defaultValue="wholesale" className="field-input">
                    {(["wholesale", "retail", "farm_gate"] as const).map((m) => <option key={m} value={m}>{t.mi.types[m]}</option>)}
                  </select>
                </Field>
                <Field label={fill(t.mi.reportPrice, { unit: t.units[product.unit] })} htmlFor="price_aed">
                  <input id="price_aed" name="price_aed" type="number" required min="0.01" step="0.01" className="field-input" dir="ltr" />
                </Field>
                <Field label={t.mi.reportDate} htmlFor="observed_on">
                  <input id="observed_on" name="observed_on" type="date" required defaultValue={isoDay(0)} min={isoDay(-14)} max={isoDay(0)} className="field-input" dir="ltr" />
                </Field>
              </div>
            </ActionForm>
            <div>
              <h3 className="font-bold">{t.mi.reportsTitle}</h3>
              <p className="mt-1 text-xs text-muted">{fill(t.mi.reportsCount, { n: num(lang, real.length, 0), need: num(lang, PRICING.minCurrent, 0) })}</p>
              {real.length === 0 ? (
                <p className="mt-3 text-sm text-muted">{t.mi.reportsNone}</p>
              ) : (
                <ul className="mt-3 grid gap-1.5 text-sm">
                  {real.slice(0, 8).map((o, i) => (
                    <li key={i} className="flex justify-between gap-3 rounded-[10px] bg-surface px-3 py-2">
                      <span>{o.market_name}, {t.emirates[o.emirate]} <span className="text-muted">({t.mi.types[o.market_type]}, {o.observed_on})</span></span>
                      <span className="font-semibold tabular-nums">{money(lang, Number(o.price_aed))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>,
          "report",
        )}

        {panel(
          t.mi.sources,
          null,
          <ul className="grid gap-2 text-sm">
            {sources.map((s) => (
              <li key={s.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{pick(lang, s.name_en, s.name_ar)}</span>
                {!s.is_active ? <Badge tone="neutral">{t.mi.notConnected}</Badge> : null}
                {s.licence_note ? <span className="text-muted">{s.licence_note}</span> : null}
              </li>
            ))}
          </ul>,
        )}
      </div>
    </>
  );
}
