import Link from "next/link";
import { SlotPhoto } from "@/components/client";
import { Badge } from "@/components/ui";
import { storageUrl } from "@/lib/env";
import { fill, money, pick } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import type { Resource } from "@/lib/resources";
import type { Lang } from "@/lib/types";

/** "450 AED per day", "Free" or "By agreement". */
export function resourcePrice(r: Pick<Resource, "price_aed" | "price_unit" | "transaction_type">, t: Dict, lang: Lang) {
  if (r.transaction_type === "lend") return t.resources.free;
  if (r.price_aed === null) return t.resources.agree;
  const per = r.price_unit && r.price_unit !== "total" ? ` ${t.common.per} ${t.resources.per[r.price_unit]}` : "";
  return `${money(lang, r.price_aed)} ${t.common.aed}${per}`;
}

const GLYPH: Record<string, string> = {
  machinery: "M4 15h9V8H7l-3 4v3Zm9-4h4l3 3v1h-7M7 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  tools: "M14 6a4 4 0 0 0-5 5l-5 5 2 2 5-5a4 4 0 0 0 5-5l-2.5 2.5-2-2L14 6Z",
  irrigation: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11Z",
  storage: "M4 9l8-5 8 5v10H4V9Zm4 10v-6h8v6",
  transport: "M3 7h11v9H3V7Zm11 3h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  supplies: "M4 8l8-4 8 4v8l-8 4-8-4V8Zm0 0 8 4 8-4m-8 4v8",
  other: "M12 4v16M4 12h16",
};

/** A stock photo per category, shown until the owner uploads their own. */
const STOCK: Record<string, string> = { machinery: "machinery", irrigation: "irrigation", transport: "transport", storage: "transport", tools: "tools" };

export function ResourceTile({ r, className = "" }: { r: Pick<Resource, "category" | "image_path">; className?: string }) {
  return (
    <span className={`relative grid place-items-center overflow-hidden bg-olive-soft text-primary ${className}`}>
      <svg viewBox="0 0 24 24" className="h-12 w-12 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={GLYPH[r.category] ?? GLYPH.other} />
      </svg>
      {r.image_path ? <SlotPhoto src={storageUrl("farm-images", r.image_path) ?? ""} className="zoom" /> : STOCK[r.category] ? <SlotPhoto src={`/images/resources/${STOCK[r.category]}.jpg`} className="zoom" /> : null}
    </span>
  );
}

export function ResourceCard({ r, t, lang }: { r: Resource; t: Dict; lang: Lang }) {
  const typeTone = { rent: "neutral", lend: "green", exchange: "neutral", sell: "terra" } as const;
  return (
    <article className="card flex flex-col">
      <Link href={`/farmer/resources/${r.id}`} tabIndex={-1} aria-hidden="true">
        <ResourceTile r={r} className="aspect-[16/9] w-full" />
      </Link>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={typeTone[r.transaction_type]}>{t.resources.types[r.transaction_type]}</Badge>
          <Badge tone="neutral">{t.resources.categories[r.category]}</Badge>
          {r.is_demo ? <Badge tone="neutral">{t.common.demo}</Badge> : null}
        </div>
        <h3 className="text-[1.05rem] font-bold leading-snug">
          <Link href={`/farmer/resources/${r.id}`} className="hover:text-primary">{pick(lang, r.name, r.name_ar)}</Link>
        </h3>
        <p className="text-sm text-muted">
          {pick(lang, r.farms?.name_en ?? null, r.farms?.name_ar ?? null)}
          {r.farms?.status === "verified" ? <span className="ms-1.5 font-semibold text-primary">✓ {t.resources.verified}</span> : null}
        </p>
        <p className="text-xs text-muted">{[r.location_note, t.emirates[r.emirate]].filter(Boolean).join(lang === "ar" ? "، " : ", ")}</p>
        <p className="mt-auto pt-2 font-display text-xl font-bold tabular-nums">{resourcePrice(r, t, lang)}</p>
        {r.available_from && r.available_to ? <p className="text-xs text-muted">{fill(t.resources.dates, { from: r.available_from, to: r.available_to })}</p> : null}
      </div>
    </article>
  );
}
