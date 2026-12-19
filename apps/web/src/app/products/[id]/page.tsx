import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toggleSaveProduct } from "@/app/actions/products";
import { ReserveForm } from "@/components/ReserveForm";
import { FarmMapLazy } from "@/components/client";
import { CategoryArt } from "@/components/art";
import { SlotPhoto } from "@/components/client";
import { Badge, btn, Notice } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { storageUrl } from "@/lib/env";
import { date, fill, money, num, pick, slug } from "@/lib/format";
import { hoursText, mapLink, type Slot } from "@/lib/hours";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { Emirate, Unit } from "@/lib/types";

type Product = {
  id: string;
  farm_id: string;
  category_id: string;
  name_en: string | null;
  name_ar: string | null;
  description_en: string | null;
  description_ar: string | null;
  unit: Unit;
  price_aed: number;
  quantity_available: number;
  is_seasonal: boolean;
  season_start_month: number | null;
  season_end_month: number | null;
  status: string;
  is_demo: boolean;
  deleted_at: string | null;
  product_categories: { name_en: string; name_ar: string } | null;
  product_images: { path: string; sort_order: number }[];
  farms: {
    id: string; name_en: string | null; name_ar: string | null; emirate: Emirate; status: string;
    offers_pickup: boolean; offers_delivery: boolean; regions: { name_en: string; name_ar: string } | null;
    address: string | null; latitude: number | null; longitude: number | null; open_time: string; close_time: string; open_days: number[];
  };
};

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t, lang } = await getDict();
  const supabase = await db();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data } = await supabase
    .from("products")
    .select(
      "*, product_categories(name_en, name_ar), product_images(path, sort_order), farms!inner(id, name_en, name_ar, emirate, status, offers_pickup, offers_delivery, address, latitude, longitude, open_time, close_time, open_days, regions(name_en, name_ar))",
    )
    .eq("id", id)
    .maybeSingle();
  const p = data as Product | null;
  if (!p || p.deleted_at) notFound();

  const now = new Date().toISOString();
  const [{ data: surplusRows }, session, { data: slotRows }] = await Promise.all([
    supabase
      .from("surplus_listings")
      .select("id, price_aed, quantity_remaining, available_until")
      .eq("product_id", id)
      .eq("status", "active")
      .gt("quantity_remaining", 0)
      .lte("available_from", now)
      .gte("available_until", now)
      .order("price_aed")
      .limit(1),
    getSession(),
    supabase.rpc("available_pickup_slots", { p_farm_id: p.farm_id, p_days: 7 }),
  ]);
  const surplus = surplusRows?.[0] ?? null;
  const slots = ((slotRows ?? []) as Slot[]).slice(0, 80);
  const pin = p.farms.latitude !== null && p.farms.longitude !== null ? { lat: Number(p.farms.latitude), lng: Number(p.farms.longitude) } : null;

  let saved = false;
  let ownFarm = false;
  if (session) {
    const [s, m] = await Promise.all([
      supabase.from("saved_products").select("product_id").eq("user_id", session.userId).eq("product_id", id).maybeSingle(),
      supabase.from("farm_members").select("farm_id").eq("user_id", session.userId).eq("farm_id", p.farm_id).maybeSingle(),
    ]);
    saved = !!s.data;
    ownFarm = !!m.data;
  }

  const regularOpen = p.status === "active" && Number(p.quantity_available) > 0;
  const canReserve = p.farms.status === "verified" && (regularOpen || !!surplus);
  const images = [...p.product_images].sort((a, b) => a.sort_order - b.sort_order);
  const cover = storageUrl("product-images", images[0]?.path);
  const name = pick(lang, p.name_en, p.name_ar);
  const description = pick(lang, p.description_en, p.description_ar);
  const sep = lang === "ar" ? "، " : ", ";

  return (
    <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <div className="relative aspect-[4/3] overflow-hidden border border-line">
          {cover ? (
            <Image src={cover} alt={name} fill priority sizes="(max-width: 1024px) 100vw, 640px" className="object-cover" />
          ) : (
            <>
              <CategoryArt kind={p.category_id} className="h-full w-full" />
                {p.name_en ? <SlotPhoto src={`/images/products/${slug(p.name_en)}.jpg`} /> : null}
            </>
          )}
        </div>
        {images.length > 1 ? (
          <ul className="mt-3 grid grid-cols-4 gap-3">
            {images.slice(1, 5).map((img) => (
              <li key={img.path} className="relative aspect-square overflow-hidden border border-line">
                <Image src={storageUrl("product-images", img.path)!} alt="" fill sizes="160px" className="object-cover" />
              </li>
            ))}
          </ul>
        ) : null}
        {description ? (
          <section className="mt-8">
            <h2 className="text-xl">{t.product.description}</h2>
            <p className="mt-2 max-w-prose whitespace-pre-line text-muted">{description}</p>
          </section>
        ) : null}
      </div>

      <div className="grid content-start gap-5">
        <div className="flex flex-wrap gap-1.5">
          {p.product_categories ? <Badge>{pick(lang, p.product_categories.name_en, p.product_categories.name_ar)}</Badge> : null}
          {surplus ? <Badge tone="terra">{t.market.surplusBadge}</Badge> : null}
          {p.is_seasonal ? <Badge tone="green">{t.market.seasonal}</Badge> : null}
          {p.is_demo ? <Badge>{t.common.demo}</Badge> : null}
        </div>
        <h1 className="text-3xl sm:text-4xl">{name}</h1>
        <p className="text-muted">
          {t.product.soldBy}{" "}
          <Link href={`/farms/${p.farms.id}`} className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-terra">
            {pick(lang, p.farms.name_en, p.farms.name_ar)}
          </Link>
          <br />
          {[p.farms.regions ? pick(lang, p.farms.regions.name_en, p.farms.regions.name_ar) : "", t.emirates[p.farms.emirate]].filter(Boolean).join(sep)}
        </p>

        <div className="border-y border-line py-4">
          <p>
            <span className="font-display text-4xl font-semibold tabular-nums">{money(lang, surplus ? surplus.price_aed : p.price_aed)}</span>{" "}
            <span className="text-muted">{t.common.aed} {t.common.per} {t.units[p.unit]}</span>
          </p>
          {surplus ? (
            <p className="mt-1 text-sm text-terra">
              {fill(t.product.surplusUntil, { date: date(lang, surplus.available_until, true) })} ·{" "}
              {fill(t.market.was, { price: `${money(lang, p.price_aed)} ${t.common.aed}` })}
            </p>
          ) : null}
          {regularOpen ? (
            <p className="mt-1 text-sm text-muted">{fill(t.market.available, { n: num(lang, p.quantity_available), unit: t.units[p.unit] })}</p>
          ) : null}
          {p.is_seasonal && p.season_start_month && p.season_end_month ? (
            <p className="mt-1 text-sm text-muted">
              {fill(t.product.season, { from: t.months[p.season_start_month - 1], to: t.months[p.season_end_month - 1] })}
            </p>
          ) : null}
        </div>

        <form action={toggleSaveProduct}>
          <input type="hidden" name="product_id" value={p.id} />
          <input type="hidden" name="saved" value={saved ? "1" : "0"} />
          <button type="submit" className={btn("outline", "sm")}>{saved ? t.product.unsave : t.product.save}</button>
        </form>

        <section id="reserve" className="border border-line bg-surface p-5">
          <h2 className="mb-4 text-xl">{t.product.reserveTitle}</h2>
          {!canReserve ? (
            <Notice>{t.product.unavailable}</Notice>
          ) : ownFarm ? (
            <Notice>{t.product.ownFarm}</Notice>
          ) : !session ? (
            <div className="grid gap-3">
              <p className="font-semibold">{lang === "ar" ? "سجّل الدخول أو أنشئ حساباً لإتمام الطلب" : "Sign in or create an account to order"}</p>
              <p className="text-sm text-muted">{lang === "ar" ? "الحساب يتيح لك وللمزرعة متابعة الطلب والاستلام أو التوصيل." : "An account lets you and the farm follow the order, the pickup slot or the delivery."}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/auth/login?next=${encodeURIComponent(`/products/${p.id}`)}`} className={btn("primary")}>{t.nav.login}</Link>
                <Link href="/auth/register" className={btn("outline")}>{t.nav.register}</Link>
              </div>
            </div>
          ) : (
            <ReserveForm
              slots={slots}
              guest={!session}
              productId={p.id}
              farmId={p.farm_id}
              unit={p.unit}
              regular={regularOpen ? { price: Number(p.price_aed), stock: Number(p.quantity_available) } : null}
              surplus={surplus ? { id: surplus.id, price: Number(surplus.price_aed), stock: Number(surplus.quantity_remaining) } : null}
              offersPickup={p.farms.offers_pickup}
              offersDelivery={p.farms.offers_delivery}
              defaultName={session?.profile.full_name ?? ""}
              defaultPhone={session?.profile.phone ?? ""}
            />
          )}
        </section>

        <section className="mt-6 grid gap-3 rounded-[16px] border border-line p-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg">{t.pickup.collectFrom}: {pick(lang, p.farms.name_en, p.farms.name_ar)}</h2>
            <span className="flex gap-1.5">
              {p.farms.offers_pickup ? <Badge tone="green">{t.pickup.badgePickup}</Badge> : null}
              {p.farms.offers_delivery ? <Badge tone="terra">{t.pickup.badgeDelivery}</Badge> : null}
            </span>
          </div>
          <p>
            <span className="font-semibold">{t.pickup.hours}:</span> <span className="tabular-nums">{hoursText(p.farms, t, lang)}</span>
          </p>
          {p.farms.address ? <p className="text-muted">{p.farms.address}</p> : null}
          {pin ? (
            <>
              <FarmMapLazy
                farms={[{ id: p.farms.id, name: pick(lang, p.farms.name_en, p.farms.name_ar), place: t.emirates[p.farms.emirate], lat: pin.lat, lng: pin.lng, listings: hoursText(p.farms, t, lang) }]}
                openLabel={t.farm.open}
                className="relative z-0 h-52 w-full rounded-[12px] border border-line"
              />
              <a href={mapLink(pin.lat, pin.lng)} target="_blank" rel="noreferrer" className="w-fit font-semibold underline underline-offset-4">{t.pickup.openMap}</a>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
