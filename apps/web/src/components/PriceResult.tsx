import type { Dict } from "@/lib/i18n/en";
import { fill, money, num } from "@/lib/format";
import type { Factor, Recommendation } from "@/lib/market";
import type { Lang } from "@/lib/types";

const pctText = (lang: Lang, p: number) => `${p > 0 ? "+" : ""}${num(lang, Math.round(p * 1000) / 10, 1)}%`;

/** One line of plain words per step of the calculation. */
export function factorLines(r: Recommendation, t: Dict, lang: Lang): { text: string; pct: string | null }[] {
  const m = t.mi.f;
  const out: { text: string; pct: string | null }[] = [];
  for (const f of r.factors as Factor[]) {
    if (f.key === "base") {
      out.push({ text: fill(f.window === 0 ? m.baseFallback : m.base, { n: num(lang, f.n, 0), from: f.from, to: f.to }), pct: `${money(lang, f.value)}` });
      if (f.outliers > 0) out.push({ text: fill(m.outliers, { n: num(lang, f.outliers, 0) }), pct: null });
      if (f.dropped > 0) out.push({ text: fill(m.dropped, { n: num(lang, f.dropped, 0) }), pct: null });
    } else if (f.key === "season") out.push({ text: f.applied ? m.seasonApplied : m.seasonSkipped, pct: f.applied ? pctText(lang, f.pct) : null });
    else if (f.key === "supplyDemand") {
      const text = f.listed === 0 && f.ordered === 0 ? m.sdNone : f.cover === null ? m.sdNoOrders : fill(m.sdCover, { n: num(lang, f.cover, 1) });
      out.push({ text, pct: pctText(lang, f.pct) });
    } else if (f.key === "quality") out.push({ text: fill(m.quality, { grade: f.grade }), pct: pctText(lang, f.pct) });
    else if (f.key === "freshness") out.push({ text: `${m.freshness}: ${t.mi.fresh[f.freshness]}`, pct: pctText(lang, f.pct) });
    else if (f.key === "location") out.push({ text: fill(m.location, { emirate: t.emirates[f.emirate] }), pct: pctText(lang, f.pct) });
    else if (f.key === "quantity") out.push({ text: m.quantity, pct: pctText(lang, f.pct) });
  }
  return out;
}

/** The fair-price result: range bar, where the farmer's price sits, confidence and the working. */
export function PriceResult({ r, t, lang }: { r: Recommendation; t: Dict; lang: Lang }) {
  const lo = r.min * 0.85;
  const hi = r.max * 1.15;
  const at = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
  const tone = r.position?.where === "within" ? "text-primary" : "text-terra";
  return (
    <div className="grid gap-4">
      {r.demoData ? (
        <p className="rounded-[10px] bg-terra-soft px-3 py-2 text-xs font-semibold text-terra">
          {fill(t.mi.insufficient, { n: num(lang, r.realCount, 0), need: num(lang, r.realNeeded, 0) })}
        </p>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p>
          <span className="block text-sm text-muted">{t.mi.fair}</span>
          <span className="font-display text-4xl font-bold tabular-nums">{money(lang, r.fair)}</span>{" "}
          <span className="text-sm text-muted">{fill(t.mi.perUnit, { unit: t.units[r.unit] })}</span>
        </p>
        <p className="text-end text-sm">
          <span className="block text-muted">{t.mi.range}</span>
          <span className="font-semibold tabular-nums">{money(lang, r.min)} – {money(lang, r.max)}</span>
        </p>
      </div>
      <div className="relative h-10" dir="ltr">
        <div className="absolute inset-x-0 top-4 h-2 rounded-full bg-surface-2" />
        <div className="absolute top-4 h-2 rounded-full bg-primary/70" style={{ left: at(r.min), width: `calc(${at(r.max)} - ${at(r.min)})` }} />
        <div className="absolute top-2.5 h-5 w-0.5 bg-ink" style={{ left: at(r.fair) }} />
        {r.position ? <div className={`absolute top-2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-bg ${r.position.where === "within" ? "bg-primary" : "bg-terra"}`} style={{ left: at(r.position.proposed) }} title={t.mi.yours} /> : null}
      </div>
      {r.position ? (
        <p className="text-sm">
          <span className={`font-bold ${tone}`}>{t.mi.where[r.position.where]}</span>{" "}
          ({t.mi.yours}: {money(lang, r.position.proposed)}, {r.position.pct > 0 ? "+" : ""}{num(lang, r.position.pct, 0)}%). {t.mi.advice[r.position.where]}
        </p>
      ) : null}
      {r.position && r.wholesale ? (
        <p className="rounded-[10px] bg-surface px-3 py-2 text-sm">
          {fill(t.mi.sentence, {
            price: money(lang, r.position.proposed),
            unit: t.units[r.unit],
            median: money(lang, r.wholesale.median),
            n: num(lang, r.wholesale.n, 0),
            kind: r.demoData ? t.mi.classes.demo : t.mi.classes.recent,
            pct: num(lang, Math.abs(Math.round((r.position.proposed / r.wholesale.median - 1) * 100)), 0),
            dir: r.position.proposed >= r.wholesale.median ? t.mi.above : t.mi.below,
          })}
        </p>
      ) : null}
      <p className="text-sm">
        <span className="font-semibold">{t.mi.confidence}:</span> {t.mi.levels[r.confidenceLevel]} ({num(lang, r.confidence, 0)}/100). {fill(t.mi.asOf, { date: r.newest })}
      </p>
      <details className="rounded-[10px] bg-surface px-3 py-2 text-sm" open>
        <summary className="cursor-pointer font-semibold">{t.mi.why}</summary>
        <ul className="mt-2 grid gap-1.5">
          {factorLines(r, t, lang).map((l) => (
            <li key={l.text} className="flex justify-between gap-3">
              <span>{l.text}</span>
              {l.pct ? <span className="whitespace-nowrap font-semibold tabular-nums">{l.pct}</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
