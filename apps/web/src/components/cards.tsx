import Image from "next/image";
import Link from "next/link";
import { CategoryArt } from "@/components/art";
import { SlotPhoto } from "@/components/client";
import { Badge } from "@/components/ui";
import { storageUrl } from "@/lib/env";
import { daysUntil, fill, money, num, pick, slug } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import type { FarmRow, Lang, ProductRow } from "@/lib/types";

export function ProductCard({ p, t, lang }: { p: ProductRow; t: Dict; lang: Lang }) {
  const image = storageUrl("product-images", p.image_path);
  const onSurplus = p.surplus_id !== null;
  const soldOut = !onSurplus && (p.status === "sold_out" || Number(p.quantity_available) <= 0);
  const price = onSurplus ? p.surplus_price_aed : p.price_aed;
  const stock = onSurplus ? p.surplus_remaining : p.quantity_available;
  const off = onSurplus && Number(p.price_aed) > 0 ? Math.round((1 - Number(price) / Number(p.price_aed)) * 100) : 0;
  const daysLeft = onSurplus && p.surplus_until ? daysUntil(p.surplus_until) : null;
  return (
    <article className="card flex flex-col">
      <Link href={`/products/${p.id}`} className="relative block aspect-[4/3] overflow-hidden bg-surface-2" tabIndex={-1} aria-hidden="true">
        {image ? (
          <Image src={image} alt="" fill sizes="(max-width: 640px) 100vw, 300px" className="zoom object-cover" />
        ) : (
          <>
            <CategoryArt kind={p.category_id} className="h-full w-full" />
            {p.name_en ? <SlotPhoto src={`/images/products/${slug(p.name_en)}.jpg`} className="zoom" /> : null}
          </>
        )}
        <span className="absolute inset-x-2.5 top-2.5 flex flex-wrap gap-1.5">
          {off > 0 ? <span className="rounded-full bg-terra px-2.5 py-0.5 text-xs font-bold text-white">{fill(t.home.off, { n: num(lang, off, 0) })}</span> : null}
          {p.is_seasonal ? <span className="rounded-full bg-bg/90 px-2.5 py-0.5 text-xs font-semibold text-olive">{t.market.seasonal}</span> : null}
          {soldOut ? <span className="rounded-full bg-ink/80 px-2.5 py-0.5 text-xs font-semibold text-bg">{t.market.soldOut}</span> : null}
          {p.is_demo ? <span className="ms-auto rounded-full bg-bg/90 px-2.5 py-0.5 text-xs font-semibold text-muted">{t.common.demo}</span> : null}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-[1.05rem] font-bold leading-snug">
          <Link href={`/products/${p.id}`} className="hover:text-primary">
            {pick(lang, p.name_en, p.name_ar)}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          <Link href={`/farms/${p.farm_id}`} className="hover:text-ink hover:underline">
            {pick(lang, p.farm_name_en, p.farm_name_ar)}
          </Link>
        </p>
        <p className="text-xs text-muted">
          {[pick(lang, p.region_en, p.region_ar), t.emirates[p.emirate]].filter(Boolean).join(lang === "ar" ? "، " : ", ")}
          {p.distance_km !== null ? ` (${fill(t.market.kmAway, { n: num(lang, p.distance_km, 0) })})` : ""}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <p className="leading-tight">
            <span className={`font-display text-2xl font-bold tabular-nums ${onSurplus ? "text-terra" : ""}`}>{money(lang, price)}</span>{" "}
            <span className="text-xs text-muted">
              {t.common.aed} {t.common.per} {t.units[p.unit]}
            </span>
            {onSurplus ? (
              <span className="block text-xs text-muted line-through">{money(lang, p.price_aed)} {t.common.aed}</span>
            ) : null}
          </p>
          {!soldOut ? (
            <p className="text-end text-xs text-muted">
              {fill(t.market.available, { n: num(lang, stock), unit: t.units[p.unit] })}
              {daysLeft !== null ? <span className="block font-semibold text-terra">{daysLeft <= 1 ? t.home.lastDay : fill(t.home.daysLeft, { n: num(lang, daysLeft, 0) })}</span> : null}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ items, t, lang }: { items: ProductRow[]; t: Dict; lang: Lang }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.id} p={p} t={t} lang={lang} />
      ))}
    </div>
  );
}

export function FarmCard({ f, t, lang, listings }: { f: FarmRow; t: Dict; lang: Lang; listings?: number }) {
  const image = storageUrl("farm-images", f.cover_image_path);
  return (
    <article className="card grid grid-cols-[7.5rem_1fr]">
      <Link href={`/farms/${f.id}`} className="relative block min-h-28 overflow-hidden">
        {image ? (
          <Image src={image} alt="" fill sizes="112px" className="object-cover" />
        ) : (
          <>
            <CategoryArt kind="farm" className="h-full w-full" />
            <SlotPhoto src={`/images/farms/${f.farm_type}.jpg`} className="zoom" />
          </>
        )}
      </Link>
      <div className="grid content-start gap-1.5 p-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="green">{t.farmTypes[f.farm_type]}</Badge>
          {f.offers_pickup ? <Badge>{t.pickup.badgePickup}</Badge> : null}
          {f.offers_delivery ? <Badge tone="terra">{t.pickup.badgeDelivery}</Badge> : null}
          {f.is_demo ? <Badge>{t.common.demo}</Badge> : null}
        </div>
        <h3 className="text-lg font-bold leading-snug">
          <Link href={`/farms/${f.id}`} className="hover:text-primary">
            {pick(lang, f.name_en, f.name_ar)}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          {[f.regions ? pick(lang, f.regions.name_en, f.regions.name_ar) : "", t.emirates[f.emirate]]
            .filter(Boolean)
            .join(lang === "ar" ? "، " : ", ")}
        </p>
        {listings !== undefined ? <p className="text-sm text-muted">{fill(t.farm.listings, { n: num(lang, listings, 0) })}</p> : null}
      </div>
    </article>
  );
}
