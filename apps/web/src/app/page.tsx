import Link from "next/link";
import type { ReactNode } from "react";
import { CategoryArt, HeroArt } from "@/components/art";
import { FarmCard, ProductGrid } from "@/components/cards";
import { FarmMapLazy, SlotPhoto } from "@/components/client";
import { btn, Empty, NotConfigured } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference, searchProducts } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { FarmRow } from "@/lib/types";

export default async function HomePage() {
  const { t, lang } = await getDict();
  const session = await getSession();
  const supabase = await db();

  const [{ categories }, surplus, season, recent, dhafra, farmCount, listingCount, emirateRows] = await Promise.all([
    getReference(),
    searchProducts({ surplusOnly: true, limit: 4 }),
    searchProducts({ inSeason: true, limit: 4 }),
    searchProducts({ limit: 8 }),
    supabase
      ? supabase
          .from("farms")
          .select("*, regions!inner(name_en, name_ar, is_pilot)")
          .eq("status", "verified")
          .is("deleted_at", null)
          .eq("regions.is_pilot", true)
          .order("created_at", { ascending: false })
          .limit(4)
      : Promise.resolve({ data: [] }),
    // The three figures under the hero are live counts of what the public can see.
    supabase
      ? supabase.from("farms").select("id", { count: "exact", head: true }).eq("status", "verified").is("deleted_at", null)
      : Promise.resolve({ count: 0 }),
    supabase
      ? supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "active").is("deleted_at", null)
      : Promise.resolve({ count: 0 }),
    supabase
      ? supabase
          .from("farms")
          .select("id, name_en, name_ar, emirate, farm_type, latitude, longitude, regions(name_en, name_ar)")
          .eq("status", "verified")
          .is("deleted_at", null)
          .limit(1000)
      : Promise.resolve({ data: [] }),
  ]);
  const dhafraFarms = (dhafra.data ?? []) as FarmRow[];
  const allFarms = (emirateRows.data ?? []) as unknown as Pick<FarmRow, "id" | "name_en" | "name_ar" | "emirate" | "farm_type" | "latitude" | "longitude" | "regions">[];
  const emirates = new Set(allFarms.map((r) => r.emirate)).size;
  const sep = lang === "ar" ? "، " : ", ";
  const onMap = allFarms
    .filter((f) => f.latitude !== null && f.longitude !== null)
    .map((f) => ({
      id: f.id,
      name: pick(lang, f.name_en, f.name_ar),
      place: [f.regions ? pick(lang, f.regions.name_en, f.regions.name_ar) : "", t.emirates[f.emirate]].filter(Boolean).join(sep),
      lat: Number(f.latitude),
      lng: Number(f.longitude),
      listings: t.farmTypes[f.farm_type],
    }));

  const section = (title: string, body: string | null, href: string, children: ReactNode) => (
    <section className="mt-16">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl">{title}</h2>
          {body ? <p className="mt-1 max-w-prose text-muted">{body}</p> : null}
        </div>
        <Link href={href} className={btn("quiet", "sm")}>
          {t.common.viewAll}
        </Link>
      </div>
      {children}
    </section>
  );

  // Alternating picture-and-text blocks that explain the idea in three steps.
  const steps = [
    { kind: "dates", title: t.home.v1Title, body: t.home.v1Body },
    { kind: "other", title: t.home.v2Title, body: t.home.v2Body },
    { kind: "vegetables", title: t.home.v3Title, body: t.home.v3Body },
  ];

  return (
    <>
      <section className="relative overflow-hidden border border-line">
        <div className="relative h-56 sm:h-72">
          <HeroArt className="absolute inset-0 h-full w-full" />
          <SlotPhoto src="/images/hero.jpg" />
        </div>
        <div className="grid gap-6 bg-surface p-6 sm:p-10 lg:grid-cols-[1.5fr_1fr] lg:items-end">
          <div>
            <h1 className="max-w-3xl text-4xl leading-tight sm:text-5xl">{t.home.heroTitle}</h1>
            <p className="mt-4 max-w-xl text-lg text-muted">{t.home.heroBody}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/marketplace" className={btn("primary")}>{t.home.ctaBrowse}</Link>
              <Link href="/how-it-works" className={btn("outline")}>{t.home.ctaHow}</Link>
            </div>
          </div>
          <form action="/marketplace" className="grid gap-2">
            <label htmlFor="home-q" className="text-sm font-semibold">
              {t.common.search}
            </label>
            <div className="flex gap-2">
              <input id="home-q" name="q" type="search" className="field-input" placeholder={t.home.searchPlaceholder} />
              <button type="submit" className={btn("primary")}>
                {t.common.search}
              </button>
            </div>
          </form>
        </div>
        {isConfigured ? (
          <dl className="grid grid-cols-3 divide-x divide-line border-t border-line bg-surface-2 text-center rtl:divide-x-reverse">
            {[
              [farmCount.count ?? 0, t.home.statsFarms],
              [listingCount.count ?? 0, t.home.statsListings],
              [emirates, t.home.statsEmirates],
            ].map(([value, label]) => (
              <div key={String(label)} className="px-3 py-4">
                <dd className="font-display text-3xl font-semibold tabular-nums">{num(lang, Number(value), 0)}</dd>
                <dt className="text-sm text-muted">{label}</dt>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      {!isConfigured ? (
        <div className="mt-10">
          <NotConfigured title={t.common.notConfiguredTitle} body={t.common.notConfiguredBody} />
        </div>
      ) : (
        <>
          <section className="mt-12">
            <h2 className="mb-4 text-2xl sm:text-3xl">{t.home.browseCategory}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/marketplace?category=${c.id}`} className="group block border border-line bg-surface hover:border-primary">
                    <div className="relative aspect-[4/3] overflow-hidden">
                      <CategoryArt kind={c.id} className="h-full w-full" />
                      <SlotPhoto src={`/images/categories/${c.id}.jpg`} />
                    </div>
                    <p className="px-3 py-2.5 font-semibold group-hover:text-primary">{pick(lang, c.name_en, c.name_ar)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {surplus.length > 0
            ? section(t.home.surplusTitle, t.home.surplusBody, "/marketplace?surplus=1", <ProductGrid items={surplus} t={t} lang={lang} />)
            : null}

          {section(
            t.home.recentTitle,
            null,
            "/marketplace",
            recent.length > 0 ? <ProductGrid items={recent} t={t} lang={lang} /> : <Empty>{t.home.empty}</Empty>,
          )}
        </>
      )}

      <section className="mt-16">
        <h2 className="mb-6 text-2xl sm:text-3xl">{t.home.valueTitle}</h2>
        <div className="grid gap-6">
          {steps.map((s, i) => (
            <article key={s.title} className="grid items-center gap-6 border border-line bg-surface sm:grid-cols-2">
              <CategoryArt kind={s.kind} className={`aspect-[16/9] w-full ${i % 2 === 1 ? "sm:order-2" : ""}`} />
              <div className="p-6">
                <p className="font-display text-5xl font-semibold text-terra tabular-nums">{num(lang, i + 1, 0)}</p>
                <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 max-w-prose text-muted">{s.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {isConfigured && season.length > 0
        ? section(t.home.seasonTitle, null, "/marketplace?season=1", <ProductGrid items={season} t={t} lang={lang} />)
        : null}

      {dhafraFarms.length > 0
        ? section(
            t.home.dhafraTitle,
            t.home.dhafraBody,
            "/farms?emirate=AUH",
            <div className="grid gap-5 md:grid-cols-2">
              {dhafraFarms.map((f) => (
                <FarmCard key={f.id} f={f} t={t} lang={lang} />
              ))}
            </div>,
          )
        : null}

      {onMap.length > 0
        ? section(t.home.mapTitle, t.home.mapBody, "/farms", <FarmMapLazy farms={onMap} openLabel={t.farm.open} />)
        : null}

      <section className="mt-16">
        <h2 className="mb-5 text-2xl sm:text-3xl">{t.home.whoTitle}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            [t.how.customersTitle, t.home.whoCustomers],
            [t.how.farmersTitle, t.home.whoFarmers],
            [t.how.govTitle, t.home.whoGov],
          ].map(([title, body]) => (
            <div key={title} className="border border-line border-t-4 border-t-primary bg-surface p-5">
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-muted">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-4">
          <Link href="/how-it-works" className={btn("quiet", "sm")}>{t.home.ctaHow}</Link>
        </p>
      </section>

      <section className="mt-16 grid gap-4 md:grid-cols-2">
        {[
          [t.bulk.homeTitle, t.bulk.homeBody, "/bulk", t.bulk.nav],
          [t.volunteer.homeTitle, t.volunteer.homeBody, "/volunteer", t.volunteer.nav],
        ].map(([title, body, href, label]) => (
          <div key={href} className="grid content-start gap-2 border border-line bg-surface p-6">
            <h2 className="text-2xl">{title}</h2>
            <p className="text-muted">{body}</p>
            <p className="pt-2">
              <Link href={href} className={btn("outline", "sm")}>{label}</Link>
            </p>
          </div>
        ))}
      </section>

      {session?.profile.role !== "farmer" ? (
        <section className="mt-16 grid gap-3 border border-line bg-surface-2 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <h2 className="text-2xl">{t.home.forFarmersTitle}</h2>
            <p className="mt-1 max-w-prose text-muted">{t.home.forFarmersBody}</p>
          </div>
          <Link href={session ? "/account" : "/auth/register"} className={btn("primary")}>
            {t.home.forFarmersCta}
          </Link>
        </section>
      ) : null}
    </>
  );
}
