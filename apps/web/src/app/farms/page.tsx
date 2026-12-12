import type { Metadata } from "next";
import { FarmCard } from "@/components/cards";
import { FarmMapLazy } from "@/components/client";
import { btn, Empty, Field, NotConfigured, PageHeader } from "@/components/ui";
import { isConfigured } from "@/lib/env";
import { fill, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import { EMIRATES, type Emirate, type FarmRow } from "@/lib/types";

export const metadata: Metadata = { title: "Farms" };

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function FarmsPage({ searchParams }: { searchParams: Promise<Raw> }) {
  const sp = await searchParams;
  const { t, lang } = await getDict();
  const supabase = await db();
  if (!isConfigured || !supabase) {
    return (
      <>
        <PageHeader title={t.farm.title} />
        <NotConfigured title={t.common.notConfiguredTitle} body={t.common.notConfiguredBody} />
      </>
    );
  }
  const { categories } = await getReference();
  const emirate = EMIRATES.includes(one(sp.emirate) as Emirate) ? (one(sp.emirate) as Emirate) : null;
  const category = categories.some((c) => c.id === one(sp.category)) ? one(sp.category) : null;

  let farmQuery = supabase
    .from("farms")
    .select("*, regions(name_en, name_ar)")
    .eq("status", "verified")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (emirate) farmQuery = farmQuery.eq("emirate", emirate);
  const [{ data: farmData }, { data: productData }] = await Promise.all([
    farmQuery,
    supabase.from("products").select("farm_id, category_id").eq("status", "active").is("deleted_at", null).limit(5000),
  ]);

  // Count live listings per farm, and note which farms grow the chosen category.
  const counts = new Map<string, number>();
  const grows = new Set<string>();
  for (const p of productData ?? []) {
    counts.set(p.farm_id, (counts.get(p.farm_id) ?? 0) + 1);
    if (category && p.category_id === category) grows.add(p.farm_id);
  }
  const farms = ((farmData ?? []) as FarmRow[]).filter((f) => !category || grows.has(f.id));
  const sep = lang === "ar" ? "، " : ", ";
  const place = (f: FarmRow) =>
    [f.regions ? pick(lang, f.regions.name_en, f.regions.name_ar) : "", t.emirates[f.emirate]].filter(Boolean).join(sep);
  const onMap = farms
    .filter((f) => f.latitude !== null && f.longitude !== null)
    .map((f) => ({
      id: f.id,
      name: pick(lang, f.name_en, f.name_ar),
      place: place(f),
      lat: Number(f.latitude),
      lng: Number(f.longitude),
      listings: fill(t.farm.listings, { n: num(lang, counts.get(f.id) ?? 0, 0) }),
    }));

  return (
    <>
      <PageHeader title={t.farm.title} lead={t.farm.intro} />
      <form action="/farms" className="mb-6 flex flex-wrap items-end gap-4">
        <Field label={t.market.emirate} htmlFor="emirate">
          <select id="emirate" name="emirate" defaultValue={emirate ?? ""} className="field-input">
            <option value="">{t.market.allEmirates}</option>
            {EMIRATES.map((e) => (
              <option key={e} value={e}>{t.emirates[e]}</option>
            ))}
          </select>
        </Field>
        <Field label={t.farm.produceFilter} htmlFor="category">
          <select id="category" name="category" defaultValue={category ?? ""} className="field-input">
            <option value="">{t.market.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{pick(lang, c.name_en, c.name_ar)}</option>
            ))}
          </select>
        </Field>
        <button type="submit" className={btn("primary", "sm")}>{t.common.apply}</button>
      </form>

      <FarmMapLazy farms={onMap} openLabel={t.farm.open} />
      <p className="mt-2 text-xs text-muted">{t.farm.notOnMap}</p>

      <div className="mt-8">
        {farms.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {farms.map((f) => (
              <FarmCard key={f.id} f={f} t={t} lang={lang} listings={counts.get(f.id) ?? 0} />
            ))}
          </div>
        ) : (
          <Empty>{t.farm.noFarms}</Empty>
        )}
      </div>
    </>
  );
}
