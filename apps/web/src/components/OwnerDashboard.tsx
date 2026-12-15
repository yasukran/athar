import Link from "next/link";
import type { ReactNode } from "react";
import { BarRow, btn } from "@/components/ui";
import { date, fill, money, nowMs, num, pick } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import { db } from "@/lib/supabase/server";
import type { Lang, Unit } from "@/lib/types";
import { forecast } from "@/lib/weather";

type Order = {
  status: string;
  total_aed: number;
  created_at: string;
  payment_status: string;
  customer_id: string | null;
  reservation_items: { product_name_en: string | null; product_name_ar: string | null; unit: Unit; quantity: number; unit_price_aed: number }[];
};
type Product = { id: string; name_en: string | null; name_ar: string | null; unit: Unit; quantity_available: number; status: string; is_seasonal: boolean; season_start_month: number | null; season_end_month: number | null };
type Demand = { id: string; product_name: string; quantity: number; unit: Unit; needed_by: string };

const DAY = 86400000;
const OPEN = ["pending", "accepted", "preparing", "ready"];

/** The owner's overview: what sold, what needs doing today, and rule-based insights. */
export async function OwnerDashboard({ farms, t, lang }: { farms: { id: string; name_en: string | null; name_ar: string | null }[]; t: Dict; lang: Lang }) {
  const supabase = (await db())!;
  const ids = farms.map((f) => f.id);
  const now = nowMs();
  const since = new Date(now - 60 * DAY).toISOString();
  const [ordersRes, productsRes, surplusRes, demandRes, placeRes] = await Promise.all([
    supabase
      .from("reservations")
      .select("status, total_aed, created_at, payment_status, customer_id, reservation_items(product_name_en, product_name_ar, unit, quantity, unit_price_aed)")
      .in("farm_id", ids)
      .gte("created_at", since)
      .limit(5000),
    supabase.from("products").select("id, name_en, name_ar, unit, quantity_available, status, is_seasonal, season_start_month, season_end_month").in("farm_id", ids).is("deleted_at", null).limit(2000),
    supabase.from("surplus_listings").select("id, available_until").in("farm_id", ids).eq("status", "active").lte("available_until", new Date(now + 2 * DAY).toISOString()),
    supabase.from("bulk_requests").select("id, product_name, quantity, unit, needed_by").eq("status", "open").order("needed_by").limit(20),
    supabase.from("farms").select("name_en, name_ar, latitude, longitude").in("id", ids).not("latitude", "is", null).limit(1),
  ]);
  const orders = ((ordersRes.data ?? []) as unknown as Order[]).filter((o) => !["cancelled", "rejected"].includes(o.status));
  const products = (productsRes.data ?? []) as Product[];
  const demand = (demandRes.data ?? []) as Demand[];
  const place = (placeRes.data ?? [])[0] as { name_en: string | null; name_ar: string | null; latitude: number; longitude: number } | undefined;
  const weather = place ? await forecast(Number(place.latitude), Number(place.longitude)) : null;

  const age = (o: Order) => (now - new Date(o.created_at).getTime()) / DAY;
  const last30 = orders.filter((o) => age(o) <= 30);
  const prev30 = orders.filter((o) => age(o) > 30);
  const sum = (list: Order[]) => list.reduce((s, o) => s + Number(o.total_aed), 0);
  const revenue = sum(last30);
  const change = prev30.length > 0 && sum(prev30) > 0 ? Math.round((revenue / sum(prev30) - 1) * 100) : null;
  const pending = orders.filter((o) => o.status === "pending").length;
  const ready = orders.filter((o) => o.status === "ready").length;
  const low = products.filter((p) => p.status === "active" && Number(p.quantity_available) > 0 && Number(p.quantity_available) <= 20);
  const paidOnline = last30.filter((o) => o.payment_status === "demo_paid").length;
  const guests = last30.filter((o) => o.customer_id === null).length;

  // One bar per day for the last 30 days, in UAE time.
  const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(d);
  const days = Array.from({ length: 30 }, (_, i) => dayKey(new Date(now - (29 - i) * DAY)));
  const perDay = new Map(days.map((d) => [d, 0]));
  for (const o of last30) {
    const k = dayKey(new Date(o.created_at));
    if (perDay.has(k)) perDay.set(k, perDay.get(k)! + Number(o.total_aed));
  }
  const peak = Math.max(1, ...perDay.values());
  const shortDay = (k: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(k));

  // Best sellers and the 14-day demand trend, per product.
  const stats = new Map<string, { name: string; unit: Unit; revenue: number; recent: number; before: number }>();
  for (const o of orders) {
    for (const i of o.reservation_items) {
      const name = pick(lang, i.product_name_en, i.product_name_ar);
      const s = stats.get(name) ?? { name, unit: i.unit, revenue: 0, recent: 0, before: 0 };
      if (age(o) <= 30) s.revenue += Number(i.quantity) * Number(i.unit_price_aed);
      if (age(o) <= 14) s.recent += Number(i.quantity);
      else if (age(o) <= 28) s.before += Number(i.quantity);
      stats.set(name, s);
    }
  }
  const best = [...stats.values()].filter((s) => s.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
  const trends = [...stats.values()]
    // Needs a real earlier period to compare with; very large swings are capped so one big order does not dominate.
    .filter((s) => s.before >= 3 && s.recent + s.before >= 8)
    .map((s) => ({ ...s, pct: Math.max(-90, Math.min(250, Math.round((s.recent / s.before - 1) * 100))) }))
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
    .slice(0, 5);

  // Which weekday brings the most orders.
  const byWeekday = new Map<string, number>();
  for (const o of orders) {
    const k = new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { weekday: "long", timeZone: "Asia/Dubai" }).format(new Date(o.created_at));
    byWeekday.set(k, (byWeekday.get(k) ?? 0) + 1);
  }
  const busiest = [...byWeekday.entries()].sort((a, b) => b[1] - a[1])[0];

  // Season changes in the next two months.
  const month = Number(new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Asia/Dubai" }).format(new Date()));
  const monthName = (m: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, m - 1, 15)));
  const ahead = (m: number) => (m - month + 12) % 12;
  const season: string[] = [];
  for (const p of products) {
    if (!p.is_seasonal || !p.season_start_month || !p.season_end_month) continue;
    const name = pick(lang, p.name_en, p.name_ar);
    if (ahead(p.season_start_month) >= 1 && ahead(p.season_start_month) <= 2) season.push(fill(t.dash.seasonStarts, { name, month: monthName(p.season_start_month) }));
    else if (ahead(p.season_end_month) <= 1) season.push(fill(t.dash.seasonEnds, { name, month: monthName(p.season_end_month) }));
  }

  const weatherLines: string[] = [];
  if (weather) {
    const hot = weather.days.filter((d) => d.max >= 38).length;
    const rain = weather.days.reduce((s, d) => s + d.rain, 0);
    const gust = Math.max(...weather.days.map((d) => d.gust));
    if (hot > 0) weatherLines.push(fill(t.dash.weatherHot, { n: num(lang, 38, 0), days: num(lang, hot, 0) }));
    if (rain >= 1) weatherLines.push(fill(t.dash.weatherRain, { mm: num(lang, rain, 1) }));
    if (gust >= 50) weatherLines.push(fill(t.dash.weatherWind, { n: num(lang, gust, 0) }));
    if (weatherLines.length === 0) {
      weatherLines.push(fill(t.dash.weatherMild, { lo: num(lang, Math.min(...weather.days.map((d) => d.min)), 0), hi: num(lang, Math.max(...weather.days.map((d) => d.max)), 0) }));
    }
  }

  const todo = [
    pending > 0 ? { text: fill(t.dash.todoPending, { n: num(lang, pending, 0) }), href: "/farmer/orders", urgent: true } : null,
    ready > 0 ? { text: fill(t.dash.todoReady, { n: num(lang, ready, 0) }), href: "/farmer/orders", urgent: false } : null,
    low.length > 0 ? { text: fill(t.dash.todoLow, { n: num(lang, low.length, 0) }), href: "/farmer/products", urgent: false } : null,
    (surplusRes.data ?? []).length > 0 ? { text: fill(t.dash.todoSurplus, { n: num(lang, (surplusRes.data ?? []).length, 0) }), href: "/farmer/surplus", urgent: false } : null,
    demand.length > 0 ? { text: fill(t.dash.todoDemand, { n: num(lang, demand.length, 0) }), href: "/farmer/demand", urgent: false } : null,
  ].filter((x) => x !== null);

  const kpi = (label: string, value: string, sub?: ReactNode) => (
    <div className="rounded-[16px] bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-4xl font-bold tabular-nums">{value}</p>
      {sub ? <p className="mt-1 text-xs text-muted">{sub}</p> : null}
    </div>
  );
  const panel = (title: string, children: ReactNode, note?: string) => (
    <section className="rounded-[16px] border border-line p-5">
      <h3 className="text-lg font-bold">{title}</h3>
      {note ? <p className="mt-1 text-xs text-muted">{note}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );

  return (
    <section className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpi(
          t.dash.revenue30,
          money(lang, revenue),
          change === null ? t.dash.noPrev : <span className={change >= 0 ? "font-semibold text-primary" : "font-semibold text-terra"}>{fill(t.dash.vsPrev, { n: `${change >= 0 ? "+" : ""}${num(lang, change, 0)}` })}</span>,
        )}
        {kpi(t.dash.orders30, num(lang, last30.length, 0), `${t.dash.paidOnline}: ${num(lang, paidOnline, 0)} · ${t.dash.guestOrders}: ${num(lang, guests, 0)}`)}
        {kpi(t.dash.avgOrder, money(lang, last30.length > 0 ? revenue / last30.length : 0))}
        {kpi(t.dash.openNow, num(lang, orders.filter((o) => OPEN.includes(o.status)).length, 0))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        {panel(
          t.dash.dailyTitle,
          <>
            <div className="flex h-44 items-end gap-[3px]" role="img" aria-label={t.dash.dailyTitle}>
              {days.map((d) => {
                const v = perDay.get(d)!;
                return (
                  <div key={d} className="group relative flex h-full flex-1 items-end">
                    <div className="w-full rounded-t-[4px] bg-primary/80 transition-colors group-hover:bg-terra" style={{ height: `${Math.max(v > 0 ? 3 : 0.5, (v / peak) * 100)}%` }} />
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-bg group-hover:block">
                      {shortDay(d)}: {money(lang, v)} {t.common.aed}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted">
              <span>{shortDay(days[0])}</span>
              <span>{shortDay(days[14])}</span>
              <span>{shortDay(days[29])}</span>
            </div>
          </>,
          t.dash.dailyNote,
        )}
        {panel(
          t.dash.todoTitle,
          todo.length === 0 ? (
            <p className="text-sm text-muted">{t.dash.todoNone}</p>
          ) : (
            <ul className="grid gap-2">
              {todo.map((x) => (
                <li key={x.text}>
                  <Link href={x.href} className={`flex items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-sm font-semibold hover:opacity-80 ${x.urgent ? "bg-terra-soft text-terra" : "bg-surface"}`}>
                    {x.text}
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          ),
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {panel(
          t.dash.topProducts,
          best.length === 0 ? (
            <p className="text-sm text-muted">{t.farmer.noSales}</p>
          ) : (
            <div className="grid gap-3">
              {best.map((b) => (
                <BarRow key={b.name} label={b.name} value={b.revenue} max={best[0].revenue} display={`${money(lang, b.revenue)} ${t.common.aed}`} />
              ))}
            </div>
          ),
          t.farmer.revenueNote,
        )}
        {panel(
          t.dash.lowStock,
          low.length === 0 ? (
            <p className="text-sm text-muted">{t.dash.todoNone}</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {low.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3">
                  <Link href={`/farmer/products/${p.id}`} className="font-semibold hover:text-primary">{pick(lang, p.name_en, p.name_ar)}</Link>
                  <span className="rounded-full bg-terra-soft px-2.5 py-0.5 text-xs font-semibold text-terra">{fill(t.dash.left, { n: num(lang, p.quantity_available), unit: t.units[p.unit] })}</span>
                </li>
              ))}
            </ul>
          ),
        )}
      </div>

      <div id="insights" className="rounded-[20px] bg-olive-soft p-5 sm:p-6">
        <h2 className="text-2xl">{t.dash.insightsTitle}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted">{t.dash.insightsNote}</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-[14px] bg-bg p-5">
            <h3 className="font-bold">{t.dash.weatherTitle}</h3>
            {weather && place ? (
              <>
                <p className="text-xs text-muted">{fill(t.dash.weatherAt, { farm: pick(lang, place.name_en, place.name_ar) })}</p>
                <ol className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
                  {weather.days.map((d) => (
                    <li key={d.date} className={`rounded-lg px-0.5 py-2 ${d.max >= 38 ? "bg-terra-soft" : d.rain >= 1 ? "bg-surface-2" : "bg-surface"}`}>
                      <span className="block text-muted">{new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { weekday: "short", timeZone: "UTC" }).format(new Date(d.date))}</span>
                      <span className="block font-display text-base font-bold tabular-nums">{num(lang, d.max, 0)}°</span>
                      <span className="block text-muted tabular-nums">{num(lang, d.min, 0)}°</span>
                    </li>
                  ))}
                </ol>
                <ul className="mt-3 grid gap-1.5 text-sm">
                  {weatherLines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">{t.dash.weatherOff}</p>
            )}
          </div>

          <div className="rounded-[14px] bg-bg p-5">
            <h3 className="font-bold">{t.dash.trendTitle}</h3>
            <p className="text-xs text-muted">{t.dash.trendBody}</p>
            {trends.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{t.dash.trendNone}</p>
            ) : (
              <ul className="mt-3 grid gap-2 text-sm">
                {trends.map((s) => {
                  const dir = s.pct >= 15 ? "up" : s.pct <= -15 ? "down" : "flat";
                  return (
                    <li key={s.name} className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{s.name}</span>
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${dir === "up" ? "bg-olive-soft text-primary" : dir === "down" ? "bg-terra-soft text-terra" : "bg-surface text-muted"}`}>
                        {dir === "flat" ? t.dash.trendFlat : `${s.pct > 0 ? "+" : ""}${num(lang, s.pct, 0)}% ${dir === "up" ? t.dash.trendUp : t.dash.trendDown}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {busiest ? <p className="mt-4 border-t border-line pt-3 text-sm">{fill(t.dash.busiestBody, { day: busiest[0] })}</p> : null}
          </div>

          <div className="rounded-[14px] bg-bg p-5">
            <h3 className="font-bold">{t.dash.seasonTitle}</h3>
            <ul className="mt-3 grid gap-2 text-sm">
              {season.length === 0 ? <li className="text-muted">{t.dash.seasonNone}</li> : season.slice(0, 5).map((l) => <li key={l}>{l}</li>)}
            </ul>
          </div>

          <div className="rounded-[14px] bg-bg p-5">
            <h3 className="font-bold">{t.dash.demandTitle}</h3>
            <ul className="mt-3 grid gap-2 text-sm">
              {demand.length === 0 ? <li className="text-muted">{t.dash.todoNone}</li> : null}
              {demand.slice(0, 4).map((d) => (
                <li key={d.id}>{fill(t.dash.demandLine, { qty: num(lang, d.quantity), unit: t.units[d.unit], name: d.product_name, date: date(lang, d.needed_by) })}</li>
              ))}
            </ul>
            <Link href="/farmer/demand" className={`${btn("outline", "sm")} mt-4`}>{t.dash.demandCta}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
