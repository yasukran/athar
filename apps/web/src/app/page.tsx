import Link from "next/link";
import { FarmCard, ProductGrid } from "@/components/cards";
import { btn, Empty, NotConfigured } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference, searchProducts } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { FarmRow } from "@/lib/types";

export default async function HomePage() {
  const { t, lang } = await getDict();
  const session = await getSession();
  const supabase = await db();

  const [{ categories }, surplus, season, recent, dhafra] = await Promise.all([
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
  ]);
  const dhafraFarms = (dhafra.data ?? []) as FarmRow[];

  const section = (title: string, body: string | null, href: string, children: React.ReactNode) => (
    <section className="mt-14">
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

  return (
    <>
      <section className="grid gap-8 border-b border-line pb-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div>
          <h1 className="max-w-3xl text-4xl leading-tight sm:text-5xl">{t.home.heroTitle}</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">{t.home.heroBody}</p>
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
      </section>

      {!isConfigured ? (
        <div className="mt-10">
          <NotConfigured title={t.common.notConfiguredTitle} body={t.common.notConfiguredBody} />
        </div>
      ) : (
        <>
          <section className="mt-10">
            <h2 className="mb-4 text-xl">{t.home.browseCategory}</h2>
            <ul className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/marketplace?category=${c.id}`}
                    className="inline-block border border-line bg-surface px-4 py-2 font-semibold hover:border-primary hover:text-primary"
                  >
                    {pick(lang, c.name_en, c.name_ar)}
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

          {season.length > 0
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
        </>
      )}

      {session?.profile.role !== "farmer" ? (
        <section className="mt-14 grid gap-3 border border-line bg-surface-2 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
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
