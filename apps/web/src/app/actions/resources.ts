"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { PRICE_UNITS, RESOURCE_CATEGORIES, RESOURCE_TYPES } from "@/lib/resources";
import { db } from "@/lib/supabase/server";
import { EMIRATES, type ActionState } from "@/lib/types";

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

/** Creates or edits a resource listing. The database checks that the person works for the farm. */
export async function saveResource(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = uuid.safeParse(formData.get("id"));
  const farm = uuid.safeParse(formData.get("farm_id"));
  const category = z.enum(RESOURCE_CATEGORIES).safeParse(formData.get("category"));
  const type = z.enum(RESOURCE_TYPES).safeParse(formData.get("transaction_type"));
  const emirate = z.enum(EMIRATES).safeParse(formData.get("emirate"));
  const name = text(formData.get("name"), 120);
  if (name.length < 2 || !category.success || !type.success || !emirate.success || (!id.success && !farm.success)) return { error: "required" };
  const priced = type.data === "rent" || type.data === "sell";
  const priceRaw = String(formData.get("price_aed") ?? "").trim();
  const price = priced && priceRaw !== "" ? Number(priceRaw) : null;
  if (price !== null && (!Number.isFinite(price) || price < 0)) return { error: "required" };
  const unit = z.enum(PRICE_UNITS).safeParse(formData.get("price_unit"));
  const from = day.safeParse(formData.get("available_from"));
  const to = day.safeParse(formData.get("available_to"));
  if (from.success && to.success && to.data < from.data) return { error: "invalid_dates" };
  const row = {
    name,
    name_ar: text(formData.get("name_ar"), 120) || null,
    description: text(formData.get("description"), 2000),
    category: category.data,
    transaction_type: type.data,
    price_aed: price,
    price_unit: price !== null ? (unit.success ? unit.data : type.data === "sell" ? "total" : "day") : null,
    emirate: emirate.data,
    location_note: text(formData.get("location_note"), 200) || null,
    available_from: from.success ? from.data : null,
    available_to: to.success ? to.data : null,
  };
  if (id.success) {
    const { error } = await supabase.from("resources").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id.data);
    if (error) return { error: errorKey(error.message) };
    revalidatePath("/farmer/resources");
    return { ok: true };
  }
  const { data, error } = await supabase.from("resources").insert({ ...row, farm_id: farm.data }).select("id").single();
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/farmer/resources");
  redirect(`/farmer/resources/${data.id}?new=1`);
}

/** Pause, resume or archive a listing. */
export async function setResourceStatus(formData: FormData) {
  const supabase = await db();
  const id = uuid.safeParse(formData.get("id"));
  const status = z.enum(["active", "paused", "archived"]).safeParse(formData.get("status"));
  if (!supabase || !id.success || !status.success) return;
  await supabase.from("resources").update({ status: status.data, updated_at: new Date().toISOString() }).eq("id", id.data);
  revalidatePath("/farmer/resources");
}

/** Records the photo a farm member has just uploaded for a listing. */
export async function setResourceImage(resourceId: string, path: string) {
  const supabase = await db();
  if (!supabase || !uuid.safeParse(resourceId).success || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path)) return;
  await supabase.from("resources").update({ image_path: path }).eq("id", resourceId);
  revalidatePath(`/farmer/resources/${resourceId}`);
}

/** Ask for a resource for a date range. All the rules (own farm, dates, clashes) are enforced in the database. */
export async function requestResource(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = uuid.safeParse(formData.get("resource_id"));
  const start = day.safeParse(formData.get("start_date"));
  const end = day.safeParse(formData.get("end_date"));
  if (!id.success || !start.success || !end.success) return { error: "invalid_dates" };
  const { error } = await supabase.rpc("request_resource", { p_resource_id: id.data, p_start: start.data, p_end: end.data, p_message: text(formData.get("message"), 1000) });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/farmer/resources");
  return { ok: true };
}

/** Accept, decline, complete or cancel a request. */
export async function respondResourceRequest(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = uuid.safeParse(formData.get("request_id"));
  const status = z.enum(["accepted", "rejected", "completed", "cancelled"]).safeParse(formData.get("status"));
  if (!id.success || !status.success) return { error: "required" };
  const { error } = await supabase.rpc("respond_resource_request", { p_request_id: id.data, p_status: status.data, p_note: text(formData.get("note"), 1000) || null });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/farmer/resources");
  return { ok: true };
}

/** Flags a listing for review. One report per person per listing. */
export async function reportResource(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = uuid.safeParse(formData.get("resource_id"));
  const reason = text(formData.get("reason"), 1000);
  if (!id.success || reason.length < 5) return { error: "required" };
  const { error } = await supabase.from("resource_reports").insert({ resource_id: id.data, reason });
  // A second report from the same person is treated as already recorded.
  if (error && !error.message.includes("duplicate")) return { error: errorKey(error.message) };
  return { ok: true };
}
