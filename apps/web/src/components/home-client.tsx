"use client";
import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import type { MapFarm } from "@/components/FarmMap";
import { FarmMapLazy, SlotPhoto } from "@/components/client";
import { useI18n } from "@/components/I18nProvider";

export type BoardItem = {
  id: string;
  name: string;
  farm: string;
  price: string;
  was: string | null;
  unit: string;
  category: string;
  photo: string | null;
};

/**
 * The price board in the hero: what farms have on sale right now, like the
 * chalkboard at a market stall. Category chips filter it without a page load.
 */
export function MarketBoard({ items, categories }: { items: BoardItem[]; categories: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const [cat, setCat] = useState<string>("all");
  const present = categories.filter((c) => items.some((i) => i.category === c.id));
  const shown = (cat === "all" ? items : items.filter((i) => i.category === cat)).slice(0, 6);
  const chip = (id: string, label: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={cat === id}
      onClick={() => setCat(id)}
      className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold transition-colors ${
        cat === id ? "bg-primary text-primary-ink" : "bg-surface-2 text-ink hover:bg-olive-soft"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex h-full flex-col rounded-[20px] border border-line bg-bg p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.55)] sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl">{t.home.boardTitle}</h2>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
          {t.home.boardBody}
        </p>
      </div>
      <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {chip("all", t.home.boardAll)}
        {present.map((c) => chip(c.id, c.name))}
      </div>
      <ul key={cat} className="mt-2 flex-1 divide-y divide-line">
        {shown.length === 0 ? <li className="py-6 text-center text-sm text-muted">{t.home.boardEmpty}</li> : null}
        {shown.map((i, n) => (
          <li key={i.id} className="board-row" style={{ animationDelay: `${n * 55}ms` }}>
            <Link href={`/products/${i.id}`} className="group flex items-center gap-3 py-2">
              <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                {i.photo ? <SlotPhoto src={i.photo} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold group-hover:text-primary">{i.name}</span>
                <span className="block truncate text-xs text-muted">{i.farm}</span>
              </span>
              <span className="text-end leading-tight">
                <span className={`font-display text-lg font-bold tabular-nums ${i.was ? "text-terra" : ""}`}>{i.price}</span>
                <span className="block text-[0.7rem] text-muted">
                  {i.was ? <s className="me-1">{i.was}</s> : null}
                  {t.common.aed} / {i.unit}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={cat === "all" ? "/marketplace" : `/marketplace?category=${cat}`}
        className="mt-2 rounded-[10px] bg-surface-2 px-4 py-2.5 text-center text-sm font-semibold hover:bg-olive-soft"
      >
        {t.home.boardMore}
      </Link>
    </div>
  );
}

/** A horizontal row that scrolls by swipe, trackpad or the two arrow buttons. */
export function Rail({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: dir * rtl * el.clientWidth * 0.8, behavior: "smooth" });
  };
  const arrow = (dir: 1 | -1) => (
    <button
      type="button"
      aria-label={dir === 1 ? "Next" : "Previous"}
      onClick={() => move(dir)}
      className="grid h-9 w-9 place-items-center rounded-full border border-line bg-bg hover:border-primary hover:text-primary"
    >
      <svg viewBox="0 0 24 24" className={`h-4 w-4 ${dir === 1 ? "rtl:rotate-180" : "rotate-180 rtl:rotate-0"}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
  return (
    <div role="group" aria-label={label}>
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:-mx-6 sm:px-6 [&>*]:w-[16.5rem] [&>*]:shrink-0 [&>*]:snap-start">
        {children}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        {arrow(-1)}
        {arrow(1)}
      </div>
    </div>
  );
}

/** A list of farms beside the map: choosing one flies the map to it, and choosing a pin highlights it in the list. */
export function FarmExplorer({ farms, openLabel, groups }: { farms: MapFarm[]; openLabel: string; groups: { id: string; name: string; farmIds: string[] }[] }) {
  const { t } = useI18n();
  const [focus, setFocus] = useState<string | null>(null);
  const [group, setGroup] = useState<string>("all");
  const visible = useMemo(
    () => (group === "all" ? farms : farms.filter((f) => groups.find((g) => g.id === group)?.farmIds.includes(f.id))),
    [farms, groups, group],
  );
  return (
    <div className="grid overflow-hidden rounded-[20px] border border-line lg:grid-cols-[22rem_1fr]">
      <div className="flex max-h-[30rem] flex-col bg-surface">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line p-3">
          {[{ id: "all", name: t.home.boardAll }, ...groups].map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => {
                setGroup(g.id);
                setFocus(null);
              }}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${group === g.id ? "bg-primary text-primary-ink" : "bg-bg hover:bg-olive-soft"}`}
            >
              {g.name}
            </button>
          ))}
        </div>
        <ul className="flex-1 overflow-y-auto">
          {visible.map((f) => (
            <li key={f.id} className="border-b border-line last:border-0">
              <button
                type="button"
                onClick={() => setFocus(f.id)}
                aria-pressed={focus === f.id}
                className={`grid w-full gap-0.5 px-4 py-3 text-start hover:bg-bg ${focus === f.id ? "bg-bg shadow-[inset_3px_0_0_var(--terra)] rtl:shadow-[inset_-3px_0_0_var(--terra)]" : ""}`}
              >
                <span className="font-semibold">{f.name}</span>
                <span className="text-xs text-muted">{f.place}</span>
                <span className="text-xs text-olive">{f.listings}</span>
              </button>
              {focus === f.id ? (
                <Link href={`/farms/${f.id}`} className="mx-4 mb-3 inline-block rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-ink">
                  {openLabel}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      <FarmMapLazy farms={visible} openLabel={openLabel} focusId={focus} onPick={setFocus} className="relative z-0 h-[22rem] w-full lg:h-[30rem]" />
    </div>
  );
}
