import Link from "next/link";
import type { ReactNode } from "react";
import { CategoryArt, HeroArt } from "@/components/art";
import { ProductCard, ProductGrid } from "@/components/cards";
import { SlotPhoto } from "@/components/client";
import { FarmExplorer, MarketBoard, Rail, type BoardItem } from "@/components/home-client";
import { btn, Empty, NotConfigured } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { money, num, pick, slug } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference, searchProducts } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Emirate, FarmRow } from "@/lib/types";

export default async function HomePage() {
  const { t, lang } = await getDict();
  const session = await getSession();
  const supabase = await db();

  const [{ categories }, surplus, seasonAll, recent, farmCount, listingCount, farmRows] = await Promise.all([
    getReference(),
    searchProducts({ surplusOnly: true, limit: 10 }),
    searchProducts({ inSeason: true, limit: 48 }),
    searchProducts({ limit: 24 }),
    // The figures in the hero are live counts of what the public can see.
    supabase
      ? supabase.from("farms").select("id", { count: "exact", head: true }).eq("status", "verified").is("deleted_at", null)
      : Promise.resolve({ count: 0 }),
    supabase
      ? supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "active").is("deleted_at", null)
      : Promise.resolve({ count: 0 }),
    supabase
      ? supabase
          .from("farms")
          .select("id, name_en, name_ar, emirate, farm_type, latitude, longitude, regions(name_en, name_ar, is_pilot)")
          .eq("status", "verified")
          .is("deleted_at", null)
          .limit(1000)
      : Promise.resolve({ data: [] }),
  ]);
  type MapRow = Pick<FarmRow, "id" | "name_en" | "name_ar" | "emirate" | "farm_type" | "latitude" | "longitude"> & {
    regions: { name_en: string; name_ar: string; is_pilot: boolean } | null;
  };
  const allFarms = ((farmRows.data ?? []) as unknown as MapRow[]).filter((f) => f.latitude !== null && f.longitude !== null);
  const emirateIds = [...new Set(allFarms.map((r) => r.emirate))] as Emirate[];
  const sep = lang === "ar" ? "، " : ", ";
  const onMap = allFarms.map((f) => ({
    id: f.id,
    name: pick(lang, f.name_en, f.name_ar),
    place: [f.regions ? pick(lang, f.regions.name_en, f.regions.name_ar) : "", t.emirates[f.emirate]].filter(Boolean).join(sep),
    lat: Number(f.latitude),
    lng: Number(f.longitude),
    listings: t.farmTypes[f.farm_type],
  }));
  const pilot = allFarms.filter((f) => f.regions?.is_pilot).map((f) => f.id);
  const mapGroups = [
    ...(pilot.length > 0 ? [{ id: "pilot", name: t.home.dhafraTitle, farmIds: pilot }] : []),
    ...emirateIds.map((e) => ({ id: e, name: t.emirates[e], farmIds: allFarms.filter((f) => f.emirate === e).map((f) => f.id) })),
  ];

  // Only produce with a real season counts as "in season"; year-round products are left out.
  const season = seasonAll.filter((p) => p.is_seasonal).slice(0, 4);
  const board: BoardItem[] = [...surplus.slice(0, 3), ...recent.filter((p) => !surplus.some((s) => s.id === p.id))].map((p) => ({
    id: p.id,
    name: pick(lang, p.name_en, p.name_ar),
    farm: pick(lang, p.farm_name_en, p.farm_name_ar),
    price: money(lang, p.surplus_id ? p.surplus_price_aed : p.price_aed),
    was: p.surplus_id ? money(lang, p.price_aed) : null,
    unit: t.units[p.unit],
    category: p.category_id,
    photo: p.name_en ? `/images/products/${slug(p.name_en)}.jpg` : null,
  }));

  const section = (title: string, body: string | null, href: string | null, children: ReactNode) => (
    <section className="mt-16">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl sm:text-4xl">{title}</h2>
          {body ? <p className="mt-2 max-w-prose text-muted">{body}</p> : null}
        </div>
        {href ? (
          <Link href={href} className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-primary hover:text-primary">
            {t.common.viewAll}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );

  const steps = [
    { title: t.home.v1Title, body: t.home.v1Body },
    { title: t.home.v2Title, body: t.home.v2Body },
    { title: t.home.v3Title, body: t.home.v3Body },
  ];
  const banners = [
    { title: t.bulk.homeTitle, body: t.bulk.homeBody, href: "/bulk", label: t.bulk.nav, photo: "/images/products/potatoes.jpg" },
    { title: t.volunteer.homeTitle, body: t.volunteer.homeBody, href: "/volunteer", label: t.volunteer.nav, photo: "/images/farms/open_field.jpg" },
  ];

  return (
    <>
      <section className="relative isolate overflow-hidden rounded-[28px] bg-[#0b2a1c] text-white">
        <HeroArt className="absolute inset-0 -z-20 h-full w-full opacity-40" />
        <div className="absolute inset-0 -z-20">
          <SlotPhoto src="/images/hero.jpg" />
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#06170e]/90 via-[#06170e]/60 to-[#06170e]/20 rtl:bg-gradient-to-l" />
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:items-stretch lg:p-12">
          <div className="flex min-w-0 flex-col justify-center py-4">
            <h1 className="max-w-xl text-5xl sm:text-6xl">{t.home.heroTitle}</h1>
            <p className="mt-5 max-w-lg text-lg text-white/85">{t.home.heroBody}</p>
            <form action="/marketplace" className="mt-7 flex max-w-lg items-center gap-2 rounded-full bg-white p-1.5 shadow-lg">
              <label htmlFor="home-q" className="sr-only">
                {t.common.search}
              </label>
              <input
                id="home-q"
                name="q"
                type="search"
                className="min-w-0 flex-1 rounded-full bg-transparent px-4 py-2 text-[#13211a] outline-none placeholder:text-[#55645a]"
                placeholder={t.home.searchPlaceholder}
              />
              <button type="submit" className="rounded-full bg-[#0e5a38] px-5 py-2.5 font-semibold text-white hover:opacity-90">
                {t.common.search}
              </button>
            </form>
            {isConfigured ? (
              <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
                {[
                  [farmCount.count ?? 0, t.home.statsFarms],
                  [listingCount.count ?? 0, t.home.statsListings],
                  [emirateIds.length, t.home.statsEmirates],
                ].map(([value, label]) => (
                  <div key={String(label)} className="flex items-baseline gap-2">
                    <dd className="font-display text-3xl font-bold tabular-nums text-gold">{num(lang, Number(value), 0)}</dd>
                    <dt className="text-sm text-white/80">{label}</dt>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          {isConfigured && board.length > 0 ? (
            <div className="min-w-0 text-ink">
              <MarketBoard items={board} categories={categories.map((c) => ({ id: c.id, name: pick(lang, c.name_en, c.name_ar) }))} />
            </div>
          ) : null}
        </div>
      </section>

      {!isConfigured ? (
        <div className="mt-10">
          <NotConfigured title={t.common.notConfiguredTitle} body={t.common.notConfiguredBody} />
        </div>
      ) : (
        <>
          <section className="mt-12" aria-label={t.home.browseCategory}>
            <ul className="grid grid-cols-4 gap-x-3 gap-y-5 lg:grid-cols-8">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/marketplace?category=${c.id}`} className="group grid justify-items-center gap-2 text-center">
                    <span className="relative block aspect-square w-full max-w-28 overflow-hidden rounded-full bg-surface-2 ring-2 ring-transparent ring-offset-2 ring-offset-bg transition-shadow group-hover:ring-primary">
                      <CategoryArt kind={c.id} className="h-full w-full" />
                      <SlotPhoto src={`/images/categories/${c.id}.jpg`} />
                    </span>
                    <span className="text-sm font-semibold leading-tight group-hover:text-primary">{pick(lang, c.name_en, c.name_ar)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {surplus.length > 0 ? (
            <section className="mt-16 rounded-[28px] bg-terra-soft p-6 sm:p-8">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-3xl text-terra sm:text-4xl">{t.home.surplusTitle}</h2>
                  <p className="mt-2 max-w-prose text-ink/80">{t.home.surplusBody}</p>
                </div>
                <Link href="/marketplace?surplus=1" className="rounded-full bg-terra px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90">
                  {t.common.viewAll}
                </Link>
              </div>
              <Rail label={t.home.surplusTitle}>
                {surplus.map((p) => (
                  <ProductCard key={p.id} p={p} t={t} lang={lang} />
                ))}
              </Rail>
            </section>
          ) : null}

          {season.length > 0 ? section(t.home.seasonTitle, null, "/marketplace?season=1", <ProductGrid items={season} t={t} lang={lang} />) : null}
        </>
      )}

      {onMap.length > 0
        ? section(t.home.mapTitle, t.home.mapPick, "/farms", <FarmExplorer farms={onMap} openLabel={t.farm.open} groups={mapGroups} />)
        : null}

      <section className="mt-16">
        <h2 className="text-3xl sm:text-4xl">{t.home.valueTitle}</h2>
        <ol className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="relative border-t-2 border-primary pt-4">
              <span className="absolute -top-4 grid h-8 w-8 place-items-center rounded-full bg-primary font-display text-sm font-bold text-primary-ink">
                {num(lang, i + 1, 0)}
              </span>
              <h3 className="mt-2 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6">
          <Link href="/how-it-works" className={btn("outline", "sm")}>{t.home.ctaHow}</Link>
        </p>
      </section>

      {isConfigured
        ? section(
            t.home.recentTitle,
            null,
            "/marketplace",
            recent.length > 0 ? <ProductGrid items={recent.slice(0, 8)} t={t} lang={lang} /> : <Empty>{t.home.empty}</Empty>,
          )
        : null}

      <section className="mt-16 overflow-hidden rounded-[28px] bg-[#0b2a1c] p-7 text-white sm:p-10">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <p className="text-sm font-semibold text-[#9fd8b4]">{lang === "ar" ? "مساعد أثر" : "Athar Assistant"}</p>
            <h2 className="mt-2 text-3xl sm:text-4xl">{lang === "ar" ? "قل ما لديك، والمساعد يتولى الباقي." : "Say what you have. The assistant does the rest."}</h2>
            <p className="mt-3 max-w-prose text-white/80">{lang === "ar" ? "لا حاجة لخبرة تقنية. يكتب المزارع جملة واحدة بالعربية أو الإنجليزية، فيجهّز المساعد الإعلان ويقترح سعراً عادلاً ويجيب عن أسئلة الطقس والمواسم. على المزارع فقط أن يراجع ويؤكد." : "No technical skill needed. A farmer types one sentence, in Arabic or English, and the assistant prepares the listing, suggests a fair price and answers questions about weather and seasons. All the farmer does is check and confirm."}</p>
            <ol className="mt-5 grid gap-2 text-sm">
              {(lang === "ar" ? ["اكتب: عندي ٤٠ كيلو خيار بسعر ٣ دراهم", "المساعد يجهّز الإعلان والسعر", "راجع، ثم انشر بضغطة واحدة"] : ["Type: I have 40 kg of cucumbers at 3 dirhams", "The assistant drafts the listing and the price", "Check it, then publish with one tap"]).map((x, i) => (
                <li key={x} className="flex items-center gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#9fd8b4] text-sm font-bold text-[#0b2a1c]">{i + 1}</span>{x}</li>
              ))}
            </ol>
            <p className="mt-6"><Link href="/farmer/assistant" className="inline-block rounded-full bg-white px-5 py-3 font-bold text-[#0b2a1c] hover:opacity-90">{lang === "ar" ? "جرّب المساعد" : "Try the assistant"}</Link></p>
          </div>
          <div className="grid gap-3 rounded-[20px] bg-white/10 p-5 text-sm" aria-hidden="true">
            <p className="ms-auto max-w-[85%] rounded-[16px] bg-[#9fd8b4] px-4 py-3 font-medium text-[#0b2a1c]">{lang === "ar" ? "عندي ٤٠ كيلو خيار طازج بسعر ٣ دراهم للكيلو" : "I have 40 kg of fresh cucumbers at 3 dirhams per kg"}</p>
            <div className="max-w-[90%] rounded-[16px] bg-white px-4 py-3 text-[#0b2a1c]">
              <p className="font-semibold">{lang === "ar" ? "جهّزت لك الإعلان:" : "I have prepared your listing:"}</p>
              <p className="mt-1">{lang === "ar" ? "خيار · ٤٠ كجم · ٣ دراهم للكيلو" : "Cucumbers · 40 kg · 3 AED per kg"}</p>
              <p className="mt-2 inline-block rounded-full bg-[#0b2a1c] px-3 py-1 text-xs font-bold text-white">{lang === "ar" ? "راجع وانشر" : "Check and publish"}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16 grid gap-5 md:grid-cols-2">
        {banners.map((b) => (
          <Link key={b.href} href={b.href} className="group relative isolate grid min-h-64 content-end overflow-hidden rounded-[24px] bg-[#0b2a1c] p-7 text-white">
            <span className="absolute inset-0 -z-20 transition-transform duration-700 group-hover:scale-105">
              <SlotPhoto src={b.photo} />
            </span>
            <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[#06170e]/90 via-[#06170e]/45 to-transparent" />
            <h2 className="text-3xl">{b.title}</h2>
            <p className="mt-2 max-w-md text-white/85">{b.body}</p>
            <span className="mt-4 w-fit rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-[#13211a] group-hover:bg-gold">{b.label}</span>
          </Link>
        ))}
      </section>

      {session?.profile.role !== "farmer" ? (
        <section className="mt-16 grid gap-4 rounded-[24px] bg-primary p-7 text-primary-ink sm:grid-cols-[1fr_auto] sm:items-center sm:p-9">
          <div>
            <h2 className="text-3xl">{t.home.forFarmersTitle}</h2>
            <p className="mt-2 max-w-prose opacity-90">{t.home.forFarmersBody}</p>
          </div>
          <Link href={session ? "/account" : "/auth/register"} className="rounded-full bg-bg px-5 py-2.5 text-center font-semibold text-ink hover:bg-gold hover:text-[#13211a]">
            {t.home.forFarmersCta}
          </Link>
        </section>
      ) : null}
    </>
  );
}
