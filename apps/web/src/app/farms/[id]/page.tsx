import Image from "next/image";
import { notFound } from "next/navigation";
import { toggleFollowFarm } from "@/app/actions/farms";
import { ProductGrid } from "@/components/cards";
import { CategoryArt } from "@/components/art";
import { FarmMapLazy, SlotPhoto } from "@/components/client";
import { Badge, btn, Empty } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { storageUrl } from "@/lib/env";
import { fill, num, pick } from "@/lib/format";
import { hoursText } from "@/lib/hours";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { FarmRow, ProductRow } from "@/lib/types";

export default async function FarmPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t, lang } = await getDict();
  const supabase = await db();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data } = await supabase.from("farms").select("*, regions(name_en, name_ar)").eq("id", id).is("deleted_at", null).maybeSingle();
  const farm = data as FarmRow | null;
  if (!farm) notFound();

  const [images, certs, products, session] = await Promise.all([
    supabase.from("farm_images").select("path").eq("farm_id", id).order("sort_order").limit(8),
    supabase.from("farm_certifications").select("id, name, issuer, status").eq("farm_id", id),
    supabase
      .from("products")
      .select("id, name_en, name_ar, unit, price_aed, quantity_available, category_id, is_seasonal, status, created_at, is_demo, product_images(path)")
      .eq("farm_id", id)
      .in("status", ["active", "sold_out"])
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(48),
    getSession(),
  ]);

  let following = false;
  if (session) {
    const { data: f } = await supabase.from("saved_farms").select("farm_id").eq("user_id", session.userId).eq("farm_id", id).maybeSingle();
    following = !!f;
  }

  const name = pick(lang, farm.name_en, farm.name_ar);
  const sep = lang === "ar" ? "، " : ", ";
  const region = farm.regions ? pick(lang, farm.regions.name_en, farm.regions.name_ar) : "";
  const cover = storageUrl("farm-images", farm.cover_image_path);
  const description = pick(lang, farm.description_en, farm.description_ar);

  // Shape the farm's products like marketplace rows so the same card renders them.
  type Listed = Omit<ProductRow, "image_path"> & { product_images: { path: string }[] };
  const rows: ProductRow[] = ((products.data ?? []) as unknown as Listed[]).map((p) => ({
    ...p,
    image_path: p.product_images?.[0]?.path ?? null,
    farm_id: farm.id,
    farm_name_en: farm.name_en,
    farm_name_ar: farm.name_ar,
    emirate: farm.emirate,
    region_en: farm.regions?.name_en ?? null,
    region_ar: farm.regions?.name_ar ?? null,
    surplus_id: null,
    surplus_price_aed: null,
    surplus_remaining: null,
    surplus_until: null,
    distance_km: null,
    total_count: 0,
  }));

  return (
    <>
      <div className="grid gap-8 border-b border-line pb-8 lg:grid-cols-[1fr_1.2fr] lg:items-end">
        <div className="relative aspect-[16/10] overflow-hidden border border-line">
          {cover ? (
            <Image src={cover} alt={name} fill priority sizes="(max-width: 1024px) 100vw, 520px" className="object-cover" />
          ) : (
            <>
              <CategoryArt kind="farm" className="h-full w-full" />
              <SlotPhoto src={`/images/farms/${farm.farm_type}.jpg`} />
            </>
          )}
        </div>
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-1.5">
            {farm.status === "verified" ? <Badge tone="green">{t.farm.verified}</Badge> : <Badge tone="terra">{t.farmStatus[farm.status]}</Badge>}
            <Badge>{t.farmTypes[farm.farm_type]}</Badge>
            {farm.is_demo ? <Badge>{t.common.demo}</Badge> : null}
          </div>
          <h1 className="text-4xl">{name}</h1>
          <p className="text-muted">
            {[region, t.emirates[farm.emirate]].filter(Boolean).join(sep)}
            {farm.size_hectares ? ` · ${fill(t.farm.size, { n: num(lang, farm.size_hectares) })}` : ""}
          </p>
          <form action={toggleFollowFarm}>
            <input type="hidden" name="farm_id" value={farm.id} />
            <input type="hidden" name="following" value={following ? "1" : "0"} />
            <button type="submit" className={btn(following ? "outline" : "primary", "sm")}>{following ? t.farm.unfollow : t.farm.follow}</button>
          </form>
        </div>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid content-start gap-8">
          {description ? (
            <section>
              <h2 className="text-2xl">{t.farm.about}</h2>
              <p className="mt-2 max-w-prose whitespace-pre-line text-muted">{description}</p>
            </section>
          ) : null}
          {(images.data ?? []).length > 1 ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(images.data ?? []).map((img) => (
                <li key={img.path} className="relative aspect-square overflow-hidden border border-line">
                  <Image src={storageUrl("farm-images", img.path)!} alt="" fill sizes="200px" className="object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <aside className="grid content-start gap-6 border border-line bg-surface p-5 text-sm">
          <section>
            <h2 className="mb-2 text-lg">{t.farm.contact}</h2>
            <p dir="ltr" className="text-start font-semibold">{farm.phone}</p>
            {farm.address ? <p className="mt-1 text-muted">{farm.address}</p> : null}
            <ul className="mt-2 grid gap-1 text-muted">
              {farm.offers_pickup ? <li>{t.farm.pickupOffered}</li> : null}
              {farm.offers_delivery ? <li>{t.farm.deliveryOffered}</li> : null}
            </ul>
            {farm.open_time ? (
              <p className="mt-3">
                <span className="font-semibold">{t.pickup.hours}:</span> <span className="tabular-nums">{hoursText({ open_time: farm.open_time, close_time: farm.close_time ?? "18:00", open_days: farm.open_days ?? [0, 1, 2, 3, 4, 5, 6] }, t, lang)}</span>
              </p>
            ) : null}
          </section>
          {farm.latitude !== null && farm.longitude !== null ? (
            <section>
              <h2 className="mb-2 text-lg">{t.farm.location}</h2>
              <FarmMapLazy
                tall={false}
                openLabel={t.farm.open}
                farms={[{ id: farm.id, name, place: [region, t.emirates[farm.emirate]].filter(Boolean).join(sep), lat: Number(farm.latitude), lng: Number(farm.longitude), listings: t.farmTypes[farm.farm_type] }]}
              />
            </section>
          ) : null}
          {farm.crops.length > 0 ? (
            <section>
              <h2 className="mb-2 text-lg">{t.farm.crops}</h2>
              <p className="text-muted">{farm.crops.join(sep)}</p>
            </section>
          ) : null}
          {farm.practices.length > 0 ? (
            <section>
              <h2 className="mb-2 text-lg">{t.farm.practices}</h2>
              <p className="text-muted">{farm.practices.join(sep)}</p>
            </section>
          ) : null}
          {(certs.data ?? []).length > 0 ? (
            <section>
              <h2 className="mb-2 text-lg">{t.farm.certifications}</h2>
              <ul className="grid gap-2">
                {(certs.data ?? []).map((c) => (
                  <li key={c.id}>
                    <span className="font-semibold">{c.name}</span>
                    {c.issuer ? <span className="text-muted"> · {c.issuer}</span> : null}
                    <br />
                    {c.status === "verified" ? <Badge tone="green">{t.farm.certVerified}</Badge> : <span className="text-xs text-muted">{t.farm.certUnverified}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>

      <section className="mt-12">
        <h2 className="mb-5 text-2xl">{t.farm.produce}</h2>
        {rows.length > 0 ? <ProductGrid items={rows} t={t} lang={lang} /> : <Empty>{t.farm.noProduce}</Empty>}
      </section>
    </>
  );
}
