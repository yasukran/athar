"use server";
import { getSession } from "@/lib/auth";
import { nowMs } from "@/lib/format";
import { recommendFor, type Freshness, type Grade, type NoRecommendation, type Recommendation } from "@/lib/market";
import { db } from "@/lib/supabase/server";
import type { Emirate, Unit } from "@/lib/types";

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
