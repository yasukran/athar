import Image from "next/image";
import Link from "next/link";
import { CategoryArt } from "@/components/art";
import { SlotPhoto } from "@/components/client";
import { Badge } from "@/components/ui";
import { storageUrl } from "@/lib/env";
import { fill, money, num, pick, slug } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import type { FarmRow, Lang, ProductRow } from "@/lib/types";

export function ProductCard({ p, t, lang }: { p: ProductRow; t: Dict; lang: Lang }) {
  const image = storageUrl("product-images", p.image_path);
  const onSurplus = p.surplus_id !== null;
  const soldOut = !onSurplus && (p.status === "sold_out" || Number(p.quantity_available) <= 0);
  const price = onSurplus ? p.surplus_price_aed : p.price_aed;
  const stock = onSurplus ? p.surplus_remaining : p.quantity_available;
  return (
    <article className="flex flex-col border border-line bg-surface">
      <Link href={`/products/${p.id}`} className="relative block aspect-[4/3] overflow-hidden">
        {image ? (
          <Image src={image} alt="" fill sizes="(max-width: 640px) 100vw, 300px" className="object-cover" />
        ) : (
          <>
            <CategoryArt kind={p.category_id} className="h-full w-full" />
            {p.name_en ? <SlotPhoto src={`/images/products/${slug(p.name_en)}.jpg`} /> : null}
          </>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap gap-1.5">
          {onSurplus ? <Badge tone="terra">{t.market.surplusBadge}</Badge> : null}
          {p.is_seasonal ? <Badge tone="green">{t.market.seasonal}</Badge> : null}
          {soldOut ? <Badge tone="danger">{t.market.soldOut}</Badge> : null}
          {p.is_demo ? <Badge>{t.common.demo}</Badge> : null}
        </div>
        <h3 className="text-lg font-semibold leading-snug">
          <Link href={`/products/${p.id}`} className="hover:text-terra">
            {pick(lang, p.name_en, p.name_ar)}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          <Link href={`/farms/${p.farm_id}`} className="hover:underline">
            {pick(lang, p.farm_name_en, p.farm_name_ar)}
          </Link>
          <br />
          {[pick(lang, p.region_en, p.region_ar), t.emirates[p.emirate]].filter(Boolean).join(lang === "ar" ? "، " : ", ")}
          {p.distance_km !== null ? ` · ${fill(t.market.kmAway, { n: num(lang, p.distance_km, 0) })}` : ""}
        </p>
        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-2">
          <p>
            <span className="font-display text-2xl font-semibold tabular-nums">{money(lang, price)}</span>{" "}
            <span className="text-sm text-muted">
              {t.common.aed} {t.common.per} {t.units[p.unit]}
            </span>
          </p>
          {!soldOut ? (
            <p className="text-sm text-muted">{fill(t.market.available, { n: num(lang, stock), unit: t.units[p.unit] })}</p>
          ) : null}
        </div>
        {onSurplus ? (
          <p className="text-xs text-muted">{fill(t.market.was, { price: `${money(lang, p.price_aed)} ${t.common.aed}` })}</p>
        ) : null}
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
    <article className="grid grid-cols-[7rem_1fr] border border-line bg-surface">
      <Link href={`/farms/${f.id}`} className="relative block min-h-28 overflow-hidden">
        {image ? (
          <Image src={image} alt="" fill sizes="112px" className="object-cover" />
        ) : (
          <>
            <CategoryArt kind="farm" className="h-full w-full" />
            <SlotPhoto src={`/images/farms/${f.farm_type}.jpg`} />
          </>
        )}
      </Link>
      <div className="grid content-start gap-1.5 p-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="green">{t.farmTypes[f.farm_type]}</Badge>
          {f.is_demo ? <Badge>{t.common.demo}</Badge> : null}
        </div>
        <h3 className="text-lg font-semibold leading-snug">
          <Link href={`/farms/${f.id}`} className="hover:text-terra">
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
