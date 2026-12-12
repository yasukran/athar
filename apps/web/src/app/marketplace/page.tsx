import type { Metadata } from "next";
import Link from "next/link";
import { ProductGrid } from "@/components/cards";
import { NearestButton } from "@/components/client";
import { btn, Empty, Field, NotConfigured, PageHeader } from "@/components/ui";
import { isConfigured } from "@/lib/env";
import { fill, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference, searchProducts, type SearchParams } from "@/lib/queries";
import { EMIRATES, type Emirate } from "@/lib/types";

export const metadata: Metadata = { title: "Marketplace" };
const PAGE_SIZE = 24;

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const positive = (v: string) => {
  const n = Number(v);
  return v !== "" && Number.isFinite(n) && n >= 0 ? n : undefined;
};

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<Raw> }) {
  const sp = await searchParams;
  const { t, lang } = await getDict();
  if (!isConfigured) {
    return (
      <>
        <PageHeader title={t.market.title} />
        <NotConfigured title={t.common.notConfiguredTitle} body={t.common.notConfiguredBody} />
      </>
    );
  }
  const { regions, categories } = await getReference();

  const emirate = EMIRATES.includes(one(sp.emirate) as Emirate) ? (one(sp.emirate) as Emirate) : undefined;
  const sortRaw = one(sp.sort);
  const lat = positive(one(sp.lat));
  const lng = positive(one(sp.lng));
  const sort: SearchParams["sort"] =
    sortRaw === "price_asc" || sortRaw === "price_desc" ? sortRaw : sortRaw === "nearest" && lat && lng ? "nearest" : "recent";
  const page = Math.max(1, Math.floor(Number(one(sp.page)) || 1));
  const filters: SearchParams = {
    query: one(sp.q).slice(0, 80) || undefined,
    emirate,
    regionId: positive(one(sp.region)),
    category: categories.some((c) => c.id === one(sp.category)) ? one(sp.category) : undefined,
    surplusOnly: one(sp.surplus) === "1",
    inSeason: one(sp.season) === "1",
    includeSoldOut: one(sp.soldout) === "1",
    minPrice: positive(one(sp.min)),
    maxPrice: positive(one(sp.max)),
    sort,
    lat,
    lng,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };
  const items = await searchProducts(filters);
  const total = Number(items[0]?.total_count ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (n: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (one(v) && k !== "page") next.set(k, one(v));
    if (n > 1) next.set("page", String(n));
    return `/marketplace?${next.toString()}`;
  };
  const visibleRegions = emirate ? regions.filter((r) => r.emirate === emirate) : regions;

  return (
    <>
      <PageHeader title={t.market.title} />
      <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
        <aside aria-label={t.market.filters}>
          <form action="/marketplace" className="grid gap-4 border border-line bg-surface p-4">
            <Field label={t.common.search} htmlFor="q">
              <input id="q" name="q" type="search" defaultValue={filters.query ?? ""} className="field-input" placeholder={t.home.searchPlaceholder} />
            </Field>
            <Field label={t.market.emirate} htmlFor="emirate">
              <select id="emirate" name="emirate" defaultValue={emirate ?? ""} className="field-input">
                <option value="">{t.market.allEmirates}</option>
                {EMIRATES.map((e) => (
                  <option key={e} value={e}>{t.emirates[e]}</option>
                ))}
              </select>
            </Field>
            <Field label={t.market.region} htmlFor="region">
              <select id="region" name="region" defaultValue={filters.regionId ?? ""} className="field-input">
                <option value="">{t.market.allRegions}</option>
                {visibleRegions.map((r) => (
                  <option key={r.id} value={r.id}>{pick(lang, r.name_en, r.name_ar)}</option>
                ))}
              </select>
            </Field>
            <Field label={t.market.category} htmlFor="category">
              <select id="category" name="category" defaultValue={filters.category ?? ""} className="field-input">
                <option value="">{t.market.allCategories}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{pick(lang, c.name_en, c.name_ar)}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.market.minPrice} htmlFor="min">
                <input id="min" name="min" type="number" min="0" step="0.5" defaultValue={filters.minPrice ?? ""} className="field-input" />
              </Field>
              <Field label={t.market.maxPrice} htmlFor="max">
                <input id="max" name="max" type="number" min="0" step="0.5" defaultValue={filters.maxPrice ?? ""} className="field-input" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="surplus" value="1" defaultChecked={filters.surplusOnly} /> {t.market.surplusOnly}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="season" value="1" defaultChecked={filters.inSeason} /> {t.market.inSeason}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="soldout" value="1" defaultChecked={filters.includeSoldOut} /> {t.market.includeSoldOut}
            </label>
            <Field label={t.market.sort} htmlFor="sort">
              <select id="sort" name="sort" defaultValue={sort} className="field-input">
                <option value="recent">{t.market.sortRecent}</option>
                <option value="price_asc">{t.market.sortPriceAsc}</option>
                <option value="price_desc">{t.market.sortPriceDesc}</option>
                {lat && lng ? <option value="nearest">{t.market.sortNearest}</option> : null}
              </select>
            </Field>
            {lat && lng ? (
              <>
                <input type="hidden" name="lat" value={lat} />
                <input type="hidden" name="lng" value={lng} />
              </>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className={btn("primary", "sm")}>{t.common.apply}</button>
              <Link href="/marketplace" className={btn("quiet", "sm")}>{t.common.clear}</Link>
            </div>
            <NearestButton />
          </form>
        </aside>

        <div>
          <p className="mb-4 text-sm text-muted">{fill(t.market.results, { n: num(lang, total, 0) })}</p>
          {items.length > 0 ? <ProductGrid items={items} t={t} lang={lang} /> : <Empty>{t.market.noResults}</Empty>}
          {pages > 1 ? (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-between gap-4 text-sm">
              {page > 1 ? <Link href={pageHref(page - 1)} className={btn("outline", "sm")}>{t.common.prev}</Link> : <span />}
              <span className="text-muted">{fill(t.common.page, { n: num(lang, page, 0), total: num(lang, pages, 0) })}</span>
              {page < pages ? <Link href={pageHref(page + 1)} className={btn("outline", "sm")}>{t.common.next}</Link> : <span />}
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}
