import { db } from "@/lib/supabase/server";
import type { Emirate, Unit } from "@/lib/types";

/**
 * Market Intelligence: data access and the fair-price engine.
 *
 * The engine is plain arithmetic over stored price observations. No language
 * model takes part in the numbers. Every weight lives in PRICING so it can be
 * tuned in one place, and every step is returned as a "factor" so the page can
 * show the farmer how the figure was reached.
 */
export const PRICING = {
  /** Observations newer than this count as the current market. */
  freshDays: 45,
  /** If fewer than this many current observations exist, the engine widens to recentDays. */
  minCurrent: 4,
  recentDays: 120,
  /**
   * Farm-direct reference = wholesale and retail prices brought to one level.
   * A farm selling direct usually sits a little above wholesale and well below retail.
   */
  toDirect: { wholesale: 1.1, retail: 0.76, farm_gate: 1 } as Record<MarketType, number>,
  quality: { A: 0.08, B: 0, C: -0.12 } as Record<Grade, number>,
  freshness: { today: 0.03, recent: 0, older: -0.06 } as Record<Freshness, number>,
  /** Share of the gap between an emirate's median and the national median that is applied. */
  locationWeight: 0.5,
  locationCap: 0.08,
  /** Share of the seasonal index applied when the engine has to fall back on older data. */
  seasonWeight: 0.6,
  /** Half-width of the suggested range around the fair price. */
  band: 0.12,
  bandLowConfidence: 0.18,
};

export type MarketType = "wholesale" | "retail" | "farm_gate";
export type Grade = "A" | "B" | "C";
export type Freshness = "today" | "recent" | "older";
export type DataClass = "live" | "recent" | "historical" | "estimate" | "demo";

export type MarketProduct = { key: string; name_en: string; name_ar: string; unit: Unit; category_id: string | null; keywords: string[] };
export type Observation = {
  product_key: string;
  emirate: Emirate;
  market_name: string;
  market_type: MarketType;
  price_aed: number;
  unit: Unit;
  source_id: string;
  data_class: DataClass;
  observed_on: string;
};
export type SupplyDemand = {
  product_key: string;
  listings: number;
  listed_qty: number;
  orders_30d: number;
  ordered_qty_30d: number;
  ordered_qty_prev_30d: number;
  bulk_requests: number;
  bulk_qty: number;
};
export type MarketSource = { id: string; name_en: string; name_ar: string; kind: string; url: string | null; licence_note: string | null; is_active: boolean };

export type Factor =
  | { key: "base"; value: number; n: number; from: string; to: string; window: number; dropped: number; outliers: number }
  | { key: "season"; pct: number; applied: boolean; index: number | null }
  | { key: "supplyDemand"; pct: number; cover: number | null; listed: number; ordered: number }
  | { key: "quality"; pct: number; grade: Grade }
  | { key: "freshness"; pct: number; freshness: Freshness }
  | { key: "location"; pct: number; emirate: Emirate; n: number }
  | { key: "quantity"; pct: number };

export type Recommendation = {
  ok: true;
  product: MarketProduct;
  unit: Unit;
  min: number;
  fair: number;
  max: number;
  confidence: number;
  confidenceLevel: "high" | "medium" | "low";
  demoData: boolean;
  /** Real (non-simulated) observations from the last 120 days, and how many are needed before they are used alone. */
  realCount: number;
  realNeeded: number;
  /** The comparable wholesale observations behind the reference, before any adjustment. */
  wholesale: { median: number; min: number; max: number; n: number } | null;
  dataClasses: DataClass[];
  sources: string[];
  factors: Factor[];
  position: { proposed: number; pct: number; where: "below" | "within" | "above" } | null;
  newest: string;
};
export type NoRecommendation = { ok: false; reason: "no_product" | "no_data" | "unit_mismatch"; product?: MarketProduct };

const DAY = 86400000;
const round2 = (n: number) => Math.round(n * 100) / 100;
export const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const quantile = (sorted: number[], q: number) => {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (pos - lo);
};
/** Drops values outside 1.5 interquartile ranges, the usual box-plot rule. */
export function withoutOutliers<T>(rows: T[], value: (r: T) => number) {
  if (rows.length < 6) return { kept: rows, removed: 0 };
  const s = rows.map(value).sort((a, b) => a - b);
  const q1 = quantile(s, 0.25);
  const q3 = quantile(s, 0.75);
  const lo = q1 - 1.5 * (q3 - q1);
  const hi = q3 + 1.5 * (q3 - q1);
  const kept = rows.filter((r) => value(r) >= lo && value(r) <= hi);
  return { kept, removed: rows.length - kept.length };
}

/** Ties a listing name ("Tomatoes, grade A", "طماطم") to a market product by its keywords. */
export function matchProduct(name: string, products: MarketProduct[]) {
  const n = name.toLowerCase();
  return products.find((p) => p.keywords.some((k) => n.includes(k))) ?? null;
}

export type PriceInput = {
  unit: Unit;
  emirate?: Emirate | null;
  grade?: Grade;
  freshness?: Freshness;
  quantity?: number | null;
  proposed?: number | null;
};

/** The fair-price calculation. Pure: the same inputs always give the same answer. */
export function recommend(product: MarketProduct, all: Observation[], sd: SupplyDemand | null, input: PriceInput, now: number): Recommendation | NoRecommendation {
  const sameUnit = all.filter((o) => o.unit === input.unit);
  if (all.length === 0) return { ok: false, reason: "no_data", product };
  if (sameUnit.length === 0) return { ok: false, reason: "unit_mismatch", product };
  const dropped = all.length - sameUnit.length;
  const age = (o: Observation) => (now - new Date(o.observed_on).getTime()) / DAY;
  const direct = (o: Observation) => Number(o.price_aed) * PRICING.toDirect[o.market_type];

  // Real observations are used alone as soon as there are enough of them.
  // Until then the simulated set fills in, and the result says so.
  const genuine = sameUnit.filter((o) => o.data_class !== "demo");
  const realCount = genuine.filter((o) => age(o) <= PRICING.recentDays).length;
  const basis = realCount >= PRICING.minCurrent ? genuine : sameUnit;

  let window = PRICING.freshDays;
  let current = basis.filter((o) => age(o) <= window);
  if (current.length < PRICING.minCurrent) {
    window = PRICING.recentDays;
    current = basis.filter((o) => age(o) <= window);
  }
  const usedFallback = current.length < PRICING.minCurrent;
  const pool = usedFallback ? basis : current;
  const { kept, removed } = withoutOutliers(pool, direct);
  const base = median(kept.map(direct));
  const dates = kept.map((o) => o.observed_on).sort();
  const factors: Factor[] = [{ key: "base", value: round2(base), n: kept.length, from: dates[0], to: dates[dates.length - 1], window: usedFallback ? 0 : window, dropped, outliers: removed }];

  // Season. Fresh observations already carry this month's level, so the index is
  // only applied when the engine had to fall back on the whole history.
  const month = new Date(now).getUTCMonth();
  const historical = basis.filter((o) => o.market_type !== "retail");
  const thisMonth = historical.filter((o) => new Date(o.observed_on).getUTCMonth() === month);
  const index = thisMonth.length >= 4 && historical.length >= 24 ? median(thisMonth.map(direct)) / median(historical.map(direct)) : null;
  const seasonPct = usedFallback && index !== null ? (index - 1) * PRICING.seasonWeight : 0;
  factors.push({ key: "season", pct: seasonPct, applied: usedFallback && index !== null, index });

  // Supply and demand on Athar itself: how many months of recent orders the listed stock would cover.
  let sdPct = 0;
  let cover: number | null = null;
  const listed = Number(sd?.listed_qty ?? 0);
  const ordered = Number(sd?.ordered_qty_30d ?? 0) + Number(sd?.bulk_qty ?? 0);
  if (sd && (listed > 0 || ordered > 0)) {
    cover = ordered > 0 ? listed / ordered : null;
    if (cover === null) sdPct = -0.03;
    else if (cover < 0.5) sdPct = 0.06;
    else if (cover < 1) sdPct = 0.03;
    else if (cover < 3) sdPct = 0;
    else if (cover < 6) sdPct = -0.03;
    else sdPct = -0.06;
  }
  factors.push({ key: "supplyDemand", pct: sdPct, cover, listed, ordered });

  const grade = input.grade ?? "B";
  factors.push({ key: "quality", pct: PRICING.quality[grade], grade });
  const freshness = input.freshness ?? "recent";
  factors.push({ key: "freshness", pct: PRICING.freshness[freshness], freshness });

  let locPct = 0;
  if (input.emirate) {
    const local = kept.filter((o) => o.emirate === input.emirate);
    if (local.length >= 3) {
      locPct = Math.max(-PRICING.locationCap, Math.min(PRICING.locationCap, (median(local.map(direct)) / base - 1) * PRICING.locationWeight));
    }
    factors.push({ key: "location", pct: locPct, emirate: input.emirate, n: local.length });
  }

  // A lot more than a month of platform demand is hard to sell at the full price.
  const qty = Number(input.quantity ?? 0);
  const qtyPct = qty > 0 && ordered > 0 && qty > ordered * 2 ? -0.03 : 0;
  if (qtyPct !== 0) factors.push({ key: "quantity", pct: qtyPct });

  const fair = base * (1 + seasonPct + sdPct + PRICING.quality[grade] + PRICING.freshness[freshness] + locPct + qtyPct);

  // Confidence: how much data, how recent, how widely spread, and what kind of source.
  const classes = [...new Set(kept.map((o) => o.data_class))];
  const demoData = classes.includes("demo");
  const medianAge = median(kept.map(age));
  let confidence = Math.min(kept.length, 20) * 2;
  confidence += medianAge <= 14 ? 20 : medianAge <= 30 ? 12 : 5;
  confidence += Math.min(new Set(kept.map((o) => o.emirate)).size, 5) * 2;
  confidence += sd && (listed > 0 || ordered > 0) ? 10 : 0;
  confidence += classes.every((c) => c === "live" || c === "recent") ? 20 : demoData ? 0 : 8;
  if (usedFallback) confidence = Math.min(confidence, 35);
  // Simulated data can never earn more than a "low" rating, however much of it there is.
  if (demoData) confidence = Math.min(confidence, 40);
  const confidenceLevel = confidence >= 70 ? "high" : confidence >= 45 ? "medium" : "low";
  const band = confidenceLevel === "low" ? PRICING.bandLowConfidence : PRICING.band;

  const min = round2(fair * (1 - band));
  const max = round2(fair * (1 + band));
  const proposed = input.proposed && input.proposed > 0 ? Number(input.proposed) : null;
  return {
    ok: true,
    product,
    unit: input.unit,
    min,
    fair: round2(fair),
    max,
    confidence: Math.round(confidence),
    confidenceLevel,
    demoData,
    dataClasses: classes,
    sources: [...new Set(kept.map((o) => o.source_id))],
    factors,
    realCount,
    realNeeded: PRICING.minCurrent,
    wholesale: (() => {
      const w = kept.filter((o) => o.market_type === "wholesale").map((o) => Number(o.price_aed));
      return w.length === 0 ? null : { median: round2(median(w)), min: Math.min(...w), max: Math.max(...w), n: w.length };
    })(),
    position: proposed === null ? null : { proposed, pct: Math.round((proposed / fair - 1) * 100), where: proposed < min ? "below" : proposed > max ? "above" : "within" },
    newest: dates[dates.length - 1],
  };
}

/** Monthly average, lowest and highest wholesale price for the last two calendar years. */
export function monthlySeries(obs: Observation[], unit: Unit) {
  const rows = obs.filter((o) => o.unit === unit && o.market_type === "wholesale");
  const years = [...new Set(rows.map((o) => o.observed_on.slice(0, 4)))].sort().slice(-2);
  return years.map((year) => ({
    year,
    months: Array.from({ length: 12 }, (_, m) => {
      const xs = rows.filter((o) => o.observed_on.startsWith(`${year}-${String(m + 1).padStart(2, "0")}`)).map((o) => Number(o.price_aed));
      return xs.length === 0 ? null : { avg: round2(xs.reduce((a, b) => a + b, 0) / xs.length), min: Math.min(...xs), max: Math.max(...xs), n: xs.length };
    }),
  }));
}

/** Current wholesale price per emirate: median, lowest and highest inside the fresh window. */
export function byEmirate(obs: Observation[], unit: Unit, now: number) {
  const rows = obs.filter((o) => o.unit === unit && o.market_type === "wholesale" && (now - new Date(o.observed_on).getTime()) / DAY <= PRICING.freshDays);
  const emirates = [...new Set(rows.map((o) => o.emirate))];
  return emirates
    .map((emirate) => {
      const xs = rows.filter((o) => o.emirate === emirate);
      const prices = xs.map((o) => Number(o.price_aed));
      return { emirate, market: xs[0].market_name, median: round2(median(prices)), min: Math.min(...prices), max: Math.max(...prices), n: xs.length, newest: xs.map((o) => o.observed_on).sort().pop()!, dataClass: xs[0].data_class };
    })
    .sort((a, b) => b.median - a.median);
}

/** Which of the four supply and demand situations a product is in, from activity on Athar. */
export function situation(sd: SupplyDemand, demandMedian: number) {
  const demand = Number(sd.ordered_qty_30d) + Number(sd.bulk_qty);
  const supply = Number(sd.listed_qty);
  const highDemand = demand > 0 && demand >= demandMedian;
  const highSupply = demand > 0 ? supply / demand >= 3 : supply > 0;
  const prev = Number(sd.ordered_qty_prev_30d);
  const change = prev > 0 ? Math.round((Number(sd.ordered_qty_30d) / prev - 1) * 100) : null;
  return { demand, supply, highDemand, highSupply, change, key: `${highDemand ? "hd" : "ld"}_${highSupply ? "hs" : "ls"}` as "hd_ls" | "hd_hs" | "ld_hs" | "ld_ls" };
}

// --- Data access -------------------------------------------------------------

export async function marketProducts(): Promise<MarketProduct[]> {
  const supabase = await db();
  if (!supabase) return [];
  const { data } = await supabase.from("market_products").select("key, name_en, name_ar, unit, category_id, keywords").order("name_en");
  return (data ?? []) as MarketProduct[];
}

export async function observationsFor(key: string): Promise<Observation[]> {
  const supabase = await db();
  if (!supabase) return [];
  const { data } = await supabase
    .from("market_observations")
    .select("product_key, emirate, market_name, market_type, price_aed, unit, source_id, data_class, observed_on")
    .eq("product_key", key)
    .order("observed_on", { ascending: false })
    .limit(3000);
  return (data ?? []) as Observation[];
}

export async function supplyDemand(): Promise<SupplyDemand[]> {
  const supabase = await db();
  if (!supabase) return [];
  const { data } = await supabase.rpc("market_supply_demand");
  return (data ?? []) as SupplyDemand[];
}

export async function marketSources(): Promise<MarketSource[]> {
  const supabase = await db();
  if (!supabase) return [];
  const { data } = await supabase.from("market_sources").select("id, name_en, name_ar, kind, url, licence_note, is_active");
  return (data ?? []) as MarketSource[];
}

/** One call that runs the engine for a listing name. Used by the price advisor and the assistant. */
export async function recommendFor(name: string, input: PriceInput, now: number, productKey?: string): Promise<Recommendation | NoRecommendation> {
  const products = await marketProducts();
  const product = productKey ? (products.find((p) => p.key === productKey) ?? null) : matchProduct(name, products);
  if (!product) return { ok: false, reason: "no_product" };
  const [obs, sd] = await Promise.all([observationsFor(product.key), supplyDemand()]);
  return recommend(product, obs, sd.find((s) => s.product_key === product.key) ?? null, input, now);
}
