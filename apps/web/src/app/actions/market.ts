"use server";
import { revalidatePath } from "next/cache";
import { errorKey, getSession } from "@/lib/auth";
import { nowMs } from "@/lib/format";
import { recommendFor, type Freshness, type Grade, type NoRecommendation, type Recommendation } from "@/lib/market";
import { db } from "@/lib/supabase/server";
import type { ActionState, Emirate, Unit } from "@/lib/types";

const UNITS = ["kg", "g", "box", "bunch", "piece", "litre", "jar"];

/**
 * Runs the fair-price engine for the listing being edited and keeps a record
 * of the inputs and the result. It only advises: nothing here changes a price.
 */
export async function analysePrice(input: {
  name: string;
  unit: string;
  price: number | null;
  quantity: number | null;
  grade: string;
  freshness: string;
  farmId: string | null;
}): Promise<Recommendation | NoRecommendation | { ok: false; reason: "not_authenticated" }> {
  const session = await getSession();
  const supabase = await db();
  if (!session || !supabase) return { ok: false, reason: "not_authenticated" };
  if (!UNITS.includes(input.unit) || !input.name.trim()) return { ok: false, reason: "no_product" };
  let emirate: Emirate | null = null;
  if (input.farmId) {
    const { data } = await supabase.from("farms").select("emirate").eq("id", input.farmId).maybeSingle();
    emirate = (data?.emirate as Emirate | undefined) ?? null;
  }
  const grade = (["A", "B", "C"].includes(input.grade) ? input.grade : "B") as Grade;
  const freshness = (["today", "recent", "older"].includes(input.freshness) ? input.freshness : "recent") as Freshness;
  const result = await recommendFor(input.name.slice(0, 120), { unit: input.unit as Unit, emirate, grade, freshness, quantity: input.quantity, proposed: input.price }, nowMs());
  if (result.ok) {
    await supabase.from("price_recommendations").insert({
      product_key: result.product.key,
      input: { name: input.name.slice(0, 120), unit: input.unit, price: input.price, quantity: input.quantity, grade, freshness, emirate },
      output: { min: result.min, fair: result.fair, max: result.max, confidence: result.confidence, demoData: result.demoData, factors: result.factors },
    });
  }
  return result;
}

/** A farm owner or worker records a price they saw. Stored as a real observation, apart from demo data. */
export async function reportPrice(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const supabase = await db();
  if (!session || !supabase) return { error: "not_authenticated" };
  const key = String(formData.get("product_key") ?? "");
  const emirate = String(formData.get("emirate") ?? "");
  const market = String(formData.get("market_name") ?? "").trim().slice(0, 120);
  const type = String(formData.get("market_type") ?? "");
  const price = Number(formData.get("price_aed"));
  const day = String(formData.get("observed_on") ?? "");
  if (!key || market.length < 2 || !["wholesale", "retail", "farm_gate"].includes(type) || !(price > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "required" };
  const { data: product } = await supabase.from("market_products").select("unit").eq("key", key).maybeSingle();
  if (!product) return { error: "required" };
  const { error } = await supabase.from("market_observations").insert({
    product_key: key,
    emirate,
    market_name: market,
    market_type: type,
    price_aed: Math.round(price * 100) / 100,
    unit: product.unit,
    source_id: "farmer-reported",
    data_class: "recent",
    observed_on: day,
    reported_by: session.userId,
  });
  if (error) return { error: error.message.includes("duplicate") ? "duplicate_report" : errorKey(error.message) };
  revalidatePath("/farmer/market");
  return { ok: true };
}
