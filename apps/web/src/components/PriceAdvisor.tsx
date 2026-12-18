"use client";
import { useRef, useState, useTransition } from "react";
import { analysePrice } from "@/app/actions/market";
import { useI18n } from "@/components/I18nProvider";
import { PriceResult } from "@/components/PriceResult";
import { btn, Notice } from "@/components/ui";
import type { NoRecommendation, Recommendation } from "@/lib/market";

type Result = Recommendation | NoRecommendation | { ok: false; reason: "not_authenticated" } | { ok: false; reason: "enter_first" };

/**
 * Sits inside the product form. "Analyse my price" reads what the farmer has
 * typed so far and shows the reference range. It never changes the price by
 * itself: the farmer can copy the fair price in with one button, or ignore it.
 */
export function PriceAdvisor() {
  const { t, lang } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const field = (name: string) => root.current?.closest("form")?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`) ?? null;

  function analyse() {
    const name = [field("name_en")?.value, field("name_ar")?.value].filter(Boolean).join(" ");
    const unit = field("unit")?.value ?? "";
    if (!name.trim() || !unit) {
      setResult({ ok: false, reason: "enter_first" });
      return;
    }
    const price = Number(field("price_aed")?.value);
    const quantity = Number(field("quantity_available")?.value);
    start(async () => {
      setResult(
        await analysePrice({
          name,
          unit,
          price: price > 0 ? price : null,
          quantity: quantity > 0 ? quantity : null,
          grade: field("advisor_grade")?.value ?? "B",
          freshness: field("advisor_freshness")?.value ?? "recent",
          farmId: field("farm_id")?.value ?? null,
        }),
      );
    });
  }
  function useFair() {
    const input = field("price_aed") as HTMLInputElement | null;
    if (!input || !result || !result.ok) return;
    // React tracks input values itself, so the native setter is used and an input event fired.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, String(result.fair));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    analyse();
  }

  const reason = result && !result.ok ? result.reason : null;
  return (
    <div ref={root} className="grid gap-4 rounded-[16px] border border-line bg-bg p-5">
      <div>
        <h3 className="text-lg font-bold">{t.mi.advisor}</h3>
        <p className="text-sm text-muted">{t.mi.advisorLead}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-semibold">
          {t.mi.grade}
          <select name="advisor_grade" defaultValue="B" className="field-input">
            {(["A", "B", "C"] as const).map((g) => <option key={g} value={g}>{t.mi.grades[g]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {t.mi.freshness}
          <select name="advisor_freshness" defaultValue="recent" className="field-input">
            {(["today", "recent", "older"] as const).map((g) => <option key={g} value={g}>{t.mi.fresh[g]}</option>)}
          </select>
        </label>
        <button type="button" onClick={analyse} disabled={pending} className={btn("outline")}>
          {pending ? t.mi.analysing : t.mi.analyse}
        </button>
      </div>
      {reason === "enter_first" ? <Notice>{t.mi.enterFirst}</Notice> : null}
      {reason === "no_product" || reason === "no_data" ? <Notice>{t.mi.noProduct}</Notice> : null}
      {reason === "unit_mismatch" ? <Notice>{t.mi.unitMismatch}</Notice> : null}
      {reason === "not_authenticated" ? <Notice tone="error">{t.errors.not_authenticated}</Notice> : null}
      {result && result.ok ? (
        <>
          <PriceResult r={result} t={t} lang={lang} />
          <button type="button" onClick={useFair} className={`${btn("outline", "sm")} w-fit`}>{t.mi.useFair}</button>
        </>
      ) : null}
    </div>
  );
}
