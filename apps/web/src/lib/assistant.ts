import { fill, money, nowMs, num, pick } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import { marketProducts, matchProduct, median, recommendFor, situation, supplyDemand, type MarketProduct, type Recommendation } from "@/lib/market";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Emirate, Lang, Unit } from "@/lib/types";
import { forecast } from "@/lib/weather";

/**
 * The farm assistant. It works out what the question is about with keyword
 * rules, looks the facts up in Athar (listings, orders, market observations,
 * the forecast, the resource exchange) and answers from those facts only.
 *
 * No language model is needed for any of this. If ANTHROPIC_API_KEY is set on
 * the server, the finished facts are passed to a model purely to phrase them
 * more naturally; the numbers and links still come from here.
 */
export type Part =
  | { type: "text"; text: string }
  | { type: "price"; rec: Recommendation }
  | { type: "links"; links: { href: string; label: string }[] }
  | { type: "draft"; name: string; quantity: number | null; unit: Unit; price: number | null; href: string; rec: Recommendation | null; missing: string[] };

export type Intent = "listing" | "price" | "weather" | "demand" | "surplus" | "irrigation" | "season" | "unknown";

const has = (m: string, words: string[]) => words.some((w) => m.includes(w));
const UNIT_WORDS: [Unit, string[]][] = [
  ["kg", ["kilograms", "kilogram", "kilos", "kilo", "kgs", "kg", "كيلوغرام", "كيلو", "كغ", "كجم"]],
  ["box", ["boxes", "box", "trays", "tray", "صناديق", "صندوق", "علبة", "علب", "طبق"]],
  ["bunch", ["bunches", "bunch", "حزمة", "حزم", "ربطة"]],
  ["piece", ["pieces", "piece", "pcs", "heads", "حبة", "حبات", "قطعة"]],
  ["litre", ["litres", "litre", "liters", "liter", "لتر"]],
  ["jar", ["jars", "jar", "مرطبان", "عبوة"]],
];
/** Arabic-Indic digits to Western, so "٤٠ كيلو" parses like "40 kg". */
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export function detectIntent(raw: string): Intent {
  const m = digits(raw.toLowerCase());
  const asksPrice = has(m, ["how much", "what price", "which price", "fair price", "should i sell", "should i charge", "price for", "price of", "بكم", "كم سعر", "سعر عادل", "كم أبيع", "السعر المناسب"]);
  const qty = UNIT_WORDS.some(([, ws]) => ws.some((w) => new RegExp(`\\d\\s*${w}(?![a-z])`).test(m)));
  if (!asksPrice && qty && has(m, ["i have", "we have", "i've got", "list", "sell", "available", "عندي", "لدي", "عندنا", "أعرض", "متوفر", "للبيع"])) return "listing";
  if (asksPrice || has(m, ["price", "سعر", "أسعار"])) return "price";
  if (has(m, ["weather", "rain", "temperature", "forecast", "wind", "hot ", "طقس", "مطر", "أمطار", "حرارة", "رياح"])) return "weather";
  if (has(m, ["leftover", "left over", "remaining", "unsold", "surplus", "waste", "excess", "متبقي", "المتبقي", "فائض", "باقي", "لم يُبع", "هدر"])) return "surplus";
  if (has(m, ["demand", "selling well", "popular", "what sells", "buyers want", "مطلوب", "الطلب", "رائج", "يطلب"])) return "demand";
  if (has(m, ["irrigat", "water", "equipment", "tractor", "machinery", "pump", "rent", "borrow", "ري", "مياه", "معدات", "جرار", "مضخة", "إيجار", "استعارة"])) return "irrigation";
  if (has(m, ["season", "crop", "plant", "grow", "suitable", "harvest", "موسم", "مواسم", "محصول", "محاصيل", "زراعة", "أزرع", "حصاد"])) return "season";
  return "unknown";
}

/** Reads "40 kg of fresh cucumbers tomorrow at 3 dirhams per kg" into listing fields. */
export function parseListing(raw: string, products: MarketProduct[]) {
  const m = digits(raw.toLowerCase());
  let unit: Unit = "kg";
  let quantity: number | null = null;
  outer: for (const [u, ws] of UNIT_WORDS) {
    for (const w of ws) {
      const hit = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${w}(?![a-z])`).exec(m);
      if (hit) {
        unit = u;
        quantity = Number(hit[1].replace(",", "."));
        break outer;
      }
    }
  }
  const priceHit = /(\d+(?:[.,]\d+)?)\s*(?:dirhams?|dhs?|aed|درهم|دراهم)/.exec(m) ?? /(?:at|for|بسعر|سعر)\s*(\d+(?:[.,]\d+)?)/.exec(m);
  const price = priceHit ? Number(priceHit[1].replace(",", ".")) : null;
  const product = matchProduct(m, products);
  let name: string | null = product?.name_en ?? null;
  if (!name) {
    const free = /(?:of|من)\s+(?:fresh\s+|طازج\s+)?([a-z\u0600-\u06ff ]{3,40}?)(?=\s+(?:available|at|for|tomorrow|today|per|بسعر|غدا|اليوم)|[.,]|$)/.exec(m);
    name = free ? free[1].trim().replace(/^\w/, (c) => c.toUpperCase()) : null;
  }
  return { name, name_ar: product?.name_ar ?? null, product, unit: product && quantity === null ? product.unit : unit, quantity, price, category: product?.category_id ?? null };
}

type Listing = { id: string; name_en: string | null; name_ar: string | null; unit: Unit; price_aed: number; quantity_available: number; farm_id: string; is_seasonal: boolean; season_start_month: number | null; season_end_month: number | null };

export async function answer(message: string, t: Dict, lang: Lang): Promise<{ intent: Intent; parts: Part[] }> {
  const a = t.assistant.a;
  const supabase = (await db())!;
  const now = nowMs();
  const intent = detectIntent(message);
  const [products, farms] = await Promise.all([marketProducts(), myFarms(["owner", "worker"])]);
  const farmIds = farms.map((f) => f.id);
  const loadListings = async () => {
    if (farmIds.length === 0) return [] as Listing[];
    const { data } = await supabase.from("products").select("id, name_en, name_ar, unit, price_aed, quantity_available, farm_id, is_seasonal, season_start_month, season_end_month").in("farm_id", farmIds).eq("status", "active").is("deleted_at", null).limit(200);
    return (data ?? []) as Listing[];
  };
  const homeFarm = async () => {
    if (farmIds.length === 0) return null;
    const { data } = await supabase.from("farms").select("name_en, name_ar, emirate, latitude, longitude").in("id", farmIds).limit(1);
    return ((data ?? [])[0] as { name_en: string | null; name_ar: string | null; emirate: Emirate; latitude: number | null; longitude: number | null } | undefined) ?? null;
  };
  const nameOf = (p: { name_en: string | null; name_ar: string | null }) => pick(lang, p.name_en, p.name_ar);
  const priceText = (r: Recommendation): Part[] => [
    { type: "text", text: fill(a.priceIntro, { name: nameOf(r.product), fair: money(lang, r.fair), unit: t.units[r.unit], min: money(lang, r.min), max: money(lang, r.max) }) },
    ...(r.position ? [{ type: "text" as const, text: fill(a.priceYours, { price: money(lang, r.position.proposed), where: r.position.where === "below" ? a.whereBelow : r.position.where === "above" ? a.whereAbove : a.whereWithin }) }] : []),
    { type: "price", rec: r },
    ...(r.demoData ? [{ type: "text" as const, text: a.priceDemo }] : []),
  ];

  if (intent === "listing") {
    const d = parseListing(message, products);
    if (!d.name || d.quantity === null) return { intent, parts: [{ type: "text", text: a.listingNeed }] };
    const farm = await homeFarm();
    const rec = d.product ? await recommendFor(d.name, { unit: d.unit, emirate: farm?.emirate ?? null, quantity: d.quantity, proposed: d.price }, now, d.product.key) : null;
    const q = new URLSearchParams({ name: d.name, unit: d.unit, qty: String(d.quantity) });
    if (d.name_ar) q.set("name_ar", d.name_ar);
    if (d.price !== null) q.set("price", String(d.price));
    if (d.category) q.set("category", d.category);
    return {
      intent,
      parts: [
        { type: "text", text: a.listingIntro },
        { type: "draft", name: lang === "ar" && d.name_ar ? d.name_ar : d.name, quantity: d.quantity, unit: d.unit, price: d.price, href: `/farmer/products/new?${q}`, rec: rec && rec.ok ? rec : null, missing: d.price === null ? [a.fieldPrice] : [] },
      ],
    };
  }

  if (intent === "price") {
    const listings = await loadListings();
    const product = matchProduct(digits(message.toLowerCase()), products);
    if (!product) return { intent, parts: [{ type: "text", text: fill(a.priceNoProduct, { list: products.map(nameOf).join(lang === "ar" ? "، " : ", ") }) }] };
    const mine = listings.find((l) => matchProduct(`${l.name_en ?? ""} ${l.name_ar ?? ""}`, products)?.key === product.key && l.unit === product.unit);
    const farm = await homeFarm();
    const rec = await recommendFor("", { unit: product.unit, emirate: farm?.emirate ?? null, quantity: mine?.quantity_available ?? null, proposed: mine?.price_aed ?? null }, now, product.key);
    if (!rec.ok) return { intent, parts: [{ type: "text", text: fill(a.priceNoData, { name: nameOf(product) }) }] };
    return { intent, parts: [...priceText(rec), { type: "links", links: [{ href: `/farmer/market?p=${product.key}`, label: t.mi.title }] }] };
  }

  if (intent === "weather") {
    const farm = await homeFarm();
    if (!farm || farm.latitude === null || farm.longitude === null) return { intent, parts: [{ type: "text", text: a.weatherNoFarm }] };
    const w = await forecast(Number(farm.latitude), Number(farm.longitude));
    if (!w) return { intent, parts: [{ type: "text", text: a.weatherOff }] };
    const hot = w.days.filter((d) => d.max >= 38).length;
    const rain = w.days.reduce((s, d) => s + d.rain, 0);
    const gust = Math.max(...w.days.map((d) => d.gust));
    const lines = [fill(a.weatherIntro, { farm: nameOf(farm), lo: num(lang, Math.min(...w.days.map((d) => d.min)), 0), hi: num(lang, Math.max(...w.days.map((d) => d.max)), 0), rain: num(lang, rain, 1), gust: num(lang, gust, 0) })];
    if (hot > 0) lines.push(fill(a.weatherHot, { n: num(lang, hot, 0) }));
    if (rain >= 1) lines.push(a.weatherRain);
    if (gust >= 50) lines.push(a.weatherWind);
    if (lines.length === 1) lines.push(a.weatherMild);
    return { intent, parts: lines.map((text) => ({ type: "text", text })) };
  }

  if (intent === "demand") {
    const sd = await supplyDemand();
    const active = sd.filter((s) => Number(s.ordered_qty_30d) > 0 || Number(s.bulk_qty) > 0);
    if (active.length === 0) return { intent, parts: [{ type: "text", text: a.demandNone }] };
    const med = median(active.map((s) => Number(s.ordered_qty_30d) + Number(s.bulk_qty)));
    const rows = active
      .map((s) => ({ s, p: products.find((p) => p.key === s.product_key), ...situation(s, med) }))
      .filter((x) => x.p)
      .sort((x, y) => y.demand - x.demand)
      .slice(0, 6);
    const { data: bulk } = await supabase.from("bulk_requests").select("product_name, quantity, unit").eq("status", "open").order("needed_by").limit(4);
    const parts: Part[] = [
      { type: "text", text: a.demandIntro },
      ...rows.map((x) => ({ type: "text" as const, text: `• ${fill(a.demandLine, { name: nameOf(x.p!), ordered: `${num(lang, Number(x.s.ordered_qty_30d))} ${t.units[x.p!.unit]}`, listed: `${num(lang, x.supply)} ${t.units[x.p!.unit]}`, quad: t.mi.quad[x.key] })}` })),
    ];
    if ((bulk ?? []).length > 0) parts.push({ type: "text", text: fill(a.demandBulk, { list: (bulk ?? []).map((b) => `${b.product_name} (${num(lang, Number(b.quantity))} ${t.units[b.unit as Unit]})`).join(lang === "ar" ? "، " : ", ") }) });
    parts.push({ type: "text", text: a.demandNote }, { type: "links", links: [{ href: "/farmer/market", label: t.mi.title }, { href: "/farmer/demand", label: a.surplusDemand }] });
    return { intent, parts };
  }

  if (intent === "surplus") {
    const [listings, sd] = await Promise.all([loadListings(), supplyDemand()]);
    // "Overstocked" = more listed than three months of this product's recent orders across Athar.
    const slow = listings
      .map((l) => {
        const p = matchProduct(`${l.name_en ?? ""} ${l.name_ar ?? ""}`, products);
        const ordered = Number(sd.find((s) => s.product_key === p?.key)?.ordered_qty_30d ?? 0);
        return { l, p, ordered };
      })
      .filter((x) => Number(x.l.quantity_available) > 0 && Number(x.l.quantity_available) > x.ordered * 3)
      .sort((x, y) => Number(y.l.quantity_available) - Number(x.l.quantity_available))
      .slice(0, 5);
    const parts: Part[] = slow.length === 0 ? [{ type: "text", text: a.surplusNone }] : [{ type: "text", text: a.surplusIntro }, ...slow.map((x) => ({ type: "text" as const, text: `• ${fill(a.surplusLine, { name: nameOf(x.l), qty: num(lang, Number(x.l.quantity_available)), unit: t.units[x.l.unit], ordered: num(lang, x.ordered) })}` }))];
    parts.push({ type: "text", text: a.surplusTips }, { type: "links", links: [{ href: "/farmer/surplus", label: a.surplusDeal }, { href: "/farmer/demand", label: a.surplusDemand }, { href: "/farmer/market", label: t.mi.title }] });
    return { intent, parts };
  }

  if (intent === "irrigation") {
    const m = message.toLowerCase();
    const wantsIrrigation = has(m, ["irrigat", "water", "pump", "ري", "مياه", "مضخة"]);
    let query = supabase.from("resources").select("id, name, name_ar, transaction_type, price_aed, price_unit").eq("status", "active").limit(5);
    if (wantsIrrigation) query = query.eq("category", "irrigation");
    const { data } = await query;
    const rows = (data ?? []) as { id: string; name: string; name_ar: string | null; transaction_type: keyof Dict["resources"]["types"]; price_aed: number | null; price_unit: keyof Dict["resources"]["per"] | null }[];
    const price = (r: (typeof rows)[number]) => (r.transaction_type === "lend" ? t.resources.free : r.price_aed === null ? t.resources.agree : `${money(lang, r.price_aed)} ${t.common.aed}${r.price_unit && r.price_unit !== "total" ? ` ${t.common.per} ${t.resources.per[r.price_unit]}` : ""}`);
    const parts: Part[] = [];
    if (wantsIrrigation) parts.push({ type: "text", text: a.irrigation });
    parts.push({ type: "text", text: rows.length > 0 ? a.irrigationRes : a.irrigationNone });
    parts.push({ type: "links", links: [...rows.map((r) => ({ href: `/farmer/resources/${r.id}`, label: fill(a.resourceLine, { name: pick(lang, r.name, r.name_ar), type: t.resources.types[r.transaction_type], price: price(r) }) })), { href: "/farmer/resources", label: a.resourcesOpen }] });
    return { intent, parts };
  }

  if (intent === "season") {
    const listings = await loadListings();
    const month = Number(new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Asia/Dubai" }).format(new Date(now)));
    const monthName = (mm: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, mm - 1, 15)));
    const ahead = (mm: number) => (mm - month + 12) % 12;
    const mine = listings
      .filter((l) => l.is_seasonal && l.season_start_month && l.season_end_month)
      .map((l) => (ahead(l.season_start_month!) >= 1 && ahead(l.season_start_month!) <= 3 ? fill(t.dash.seasonStarts, { name: nameOf(l), month: monthName(l.season_start_month!) }) : ahead(l.season_end_month!) <= 1 ? fill(t.dash.seasonEnds, { name: nameOf(l), month: monthName(l.season_end_month!) }) : null))
      .filter((x): x is string => x !== null)
      .slice(0, 4);
    const parts: Part[] = [{ type: "text", text: a.season }];
    if (mine.length > 0) parts.push({ type: "text", text: a.seasonMine }, ...mine.map((text) => ({ type: "text" as const, text: `• ${text}` })));
    parts.push({ type: "text", text: a.harvest }, { type: "links", links: [{ href: "/farmer#insights", label: t.dash.insightsTitle }, { href: "/farmer/market", label: t.mi.title }] });
    return { intent, parts };
  }

  return { intent, parts: [{ type: "text", text: a.unknown }] };
}

/** Whether an AI model is configured to phrase answers. */
export const aiWording = () => Boolean(process.env.ANTHROPIC_API_KEY);

/**
 * Optional: asks a language model to rewrite the text lines more naturally.
 * It is told to keep every number and to add nothing. Any failure, or no key,
 * returns the original lines untouched.
 */
export async function reword(question: string, lines: string[], lang: Lang): Promise<string[] | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || lines.length === 0) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
        max_tokens: 700,
        system:
          `You are the assistant inside Athar, a UAE farm marketplace. Rewrite the FACTS below as one short, friendly answer to the farmer's question in ${lang === "ar" ? "Arabic" : "English"}. ` +
          "Use only the facts given. Keep every number, unit, date and caveat exactly, including any statement that prices are simulated demo data. Do not add advice, prices or claims that are not in the facts. Plain text, no markdown.",
        messages: [{ role: "user", content: `Question: ${question}\n\nFACTS:\n${lines.join("\n")}` }],
      }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = body.content?.find((c) => c.type === "text")?.text?.trim();
    return text ? [text] : null;
  } catch {
    return null;
  }
}
