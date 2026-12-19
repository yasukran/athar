import type { Metadata } from "next";
import { TripPlanner, type Destination, type MyPickup } from "@/components/TripPlanner";
import { Notice, NotConfigured, PageHeader } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { isoDay, nowMs, num, pick } from "@/lib/format";
import { hoursText } from "@/lib/hours";
import { getDict } from "@/lib/i18n";
import { getReference } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Emirate } from "@/lib/types";

export const metadata: Metadata = { title: "Plan your visit to Al Dhafra" };

type FarmRow = {
  id: string; name_en: string | null; name_ar: string | null; emirate: Emirate; farm_type: string; latitude: number; longitude: number; is_demo: boolean;
  offers_pickup: boolean; offers_delivery: boolean; open_time: string; close_time: string; open_days: number[];
  regions: { name_en: string; name_ar: string; is_pilot: boolean } | null;
};

/** Trip planner: farms on Athar as destinations, with the visitor's own booked pickups built in. */
export default async function VisitPage({ searchParams }: { searchParams: Promise<{ stops?: string; date?: string }> }) {
  const { t, lang } = await getDict();
  const supabase = await db();
  if (!supabase) return <NotConfigured title={t.common.notConfiguredTitle} body={t.common.notConfiguredBody} />;
  const q = await searchParams;
  const session = await getSession();
  const today = isoDay(0);
  const now = nowMs();
  const [{ data: farmRows }, { data: productRows }, { categories }, pickupRows, upcoming] = await Promise.all([
    supabase.from("farms").select("id, name_en, name_ar, emirate, farm_type, latitude, longitude, is_demo, offers_pickup, offers_delivery, open_time, close_time, open_days, regions(name_en, name_ar, is_pilot)").eq("status", "verified").is("deleted_at", null).not("latitude", "is", null).limit(500),
    supabase.from("products").select("farm_id, name_en, name_ar, category_id").eq("status", "active").is("deleted_at", null).gt("quantity_available", 0).limit(2000),
    getReference(),
    session
      ? supabase.from("reservations").select("farm_id, pickup_at, reference").eq("customer_id", session.userId).eq("fulfilment", "pickup").not("pickup_at", "is", null).gte("pickup_at", new Date(now).toISOString()).not("status", "in", "(cancelled,rejected,completed)").limit(50)
      : Promise.resolve({ data: [] }),
    // A platform-wide count for the insights panel. Guests and customers cannot read other people's orders, so this is only filled for officials.
    session?.profile.role === "gov_admin"
      ? supabase.from("reservations").select("id", { count: "exact", head: true }).eq("fulfilment", "pickup").gte("pickup_at", new Date(now).toISOString()).lte("pickup_at", new Date(now + 7 * 86400000).toISOString())
      : Promise.resolve({ count: null }),
  ]);
  const sep = lang === "ar" ? "، " : ", ";
  const products = (productRows ?? []) as { farm_id: string; name_en: string | null; name_ar: string | null; category_id: string }[];
  const destinations: Destination[] = ((farmRows ?? []) as unknown as FarmRow[]).map((f) => {
    const mine = products.filter((p) => p.farm_id === f.id);
    return {
      id: f.id,
      name: pick(lang, f.name_en, f.name_ar),
      place: [f.regions ? pick(lang, f.regions.name_en, f.regions.name_ar) : "", t.emirates[f.emirate]].filter(Boolean).join(sep),
      emirate: f.emirate,
      pilot: Boolean(f.regions?.is_pilot),
      type: f.farm_type,
      typeLabel: t.farmTypes[f.farm_type as keyof typeof t.farmTypes] ?? f.farm_type,
      lat: Number(f.latitude),
      lng: Number(f.longitude),
      demo: f.is_demo,
      pickup: f.offers_pickup,
      delivery: f.offers_delivery,
      open: f.open_time,
      close: f.close_time,
      days: f.open_days,
      hours: hoursText(f, t, lang),
      products: mine.slice(0, 4).map((p) => pick(lang, p.name_en, p.name_ar)),
      categories: [...new Set(mine.map((p) => p.category_id))],
    };
  });
  // Well-known public places in Al Dhafra. Positions are approximate; they are not partners and are not bookable here.
  const PLACES: [string, string, string, string, string, number, number][] = [
    ["liwa-oasis", "Liwa Oasis", "واحة ليوا", "Liwa", "ليوا", 23.137, 53.777],
    ["tal-moreeb", "Tal Moreeb dune", "تل مرعب", "Liwa", "ليوا", 22.975, 53.783],
    ["madinat-zayed", "Madinat Zayed", "مدينة زايد", "Madinat Zayed", "مدينة زايد", 23.684, 53.705],
    ["al-mirfa", "Al Mirfa beach", "شاطئ المرفأ", "Al Mirfa", "المرفأ", 24.097, 53.487],
    ["sir-bani-yas", "Sir Bani Yas Island", "جزيرة صير بني ياس", "Al Dhannah", "الظنة", 24.33, 52.6],
    ["jebel-dhanna", "Jebel Dhanna", "جبل الظنة", "Al Dhannah", "الظنة", 24.18, 52.61],
  ];
  for (const [id, en, ar, placeEn, placeAr, lat, lng] of PLACES) {
    destinations.push({
      id: `place-${id}`, name: lang === "ar" ? ar : en, place: [lang === "ar" ? placeAr : placeEn, t.emirates.AUH].join(sep), emirate: "AUH" as Emirate, pilot: true,
      type: "attraction", typeLabel: lang === "ar" ? "معلم محلي" : "Local attraction", lat, lng, demo: false, pickup: false, delivery: false,
      open: "06:00", close: "22:00", days: [0, 1, 2, 3, 4, 5, 6], hours: lang === "ar" ? "تحقق من الأوقات قبل الزيارة" : "Check times before you go", products: [], categories: [],
    });
  }
  const pickups: MyPickup[] = ((pickupRows.data ?? []) as { farm_id: string; pickup_at: string; reference: string }[]).map((p) => ({ farmId: p.farm_id, at: p.pickup_at, reference: p.reference }));
  const initialStops = (q.stops ?? "").split(",").filter((s) => /^([0-9a-f-]{36}|place-[a-z-]{3,20})$/i.test(s)).slice(0, 12);
  const initialDate = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) && q.date >= today ? q.date : isoDay(1);
  const pilotOpen = destinations.filter((d) => d.pilot && !d.demo).length;
  const row = (label: string, value: string, source: string, off = false) => (
    <div className="rounded-[14px] bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`mt-1 ${off ? "text-sm font-semibold text-terra" : "font-display text-3xl font-bold tabular-nums"}`}>{value}</dd>
      <dd className="mt-1 text-xs text-muted">{source}</dd>
    </div>
  );
  return (
    <>
      <PageHeader title={t.visit.title} lead={t.visit.lead} />
      {destinations.some((d) => d.demo) ? <div className="mb-6"><Notice>{t.visit.demoNote}</Notice></div> : null}
      {initialStops.length > 0 && q.date ? <div className="mb-6"><Notice tone="success">{t.visit.fromOrder}</Notice></div> : null}
      <TripPlanner destinations={destinations} pickups={pickups} categories={categories.map((c) => ({ id: c.id, name: pick(lang, c.name_en, c.name_ar) }))} initialStops={initialStops} initialDate={initialDate} today={today} />

      <section className="mt-12 rounded-[16px] border border-line p-5 sm:p-6">
        <h2 className="text-2xl">{t.visit.insightsTitle}</h2>
        <p className="mt-1 text-sm text-muted">{t.visit.insightsLead}</p>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {row(t.visit.insightFarms, num(lang, pilotOpen, 0), t.visit.platform)}
          {upcoming.count === null ? null : row(t.visit.insightPickups, num(lang, upcoming.count ?? 0, 0), t.visit.platform)}
          {row(t.visit.insightVisitors, t.visit.unavailable, "", true)}
          {row(t.visit.insightEvents, t.visit.unavailable, "", true)}
        </dl>
        <p className="mt-4 text-xs text-muted">{t.visit.insightsNote}</p>
      </section>
    </>
  );
}
