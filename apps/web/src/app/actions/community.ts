"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { normalisePhone } from "@/lib/format";
import { db } from "@/lib/supabase/server";
import { EMIRATES, UNITS, type ActionState } from "@/lib/types";

const uuid = z.string().uuid();
const today = () => new Date().toISOString().slice(0, 10);

/** A customer or business posts what it needs in bulk. Farms that sell the category are notified by the database. */
export async function createBulkRequest(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const product = String(formData.get("product_name") ?? "").trim();
  const category = z.string().regex(/^[a-z][a-z0-9_]*$/).safeParse(formData.get("category_id"));
  const unit = z.enum(UNITS).safeParse(formData.get("unit"));
  const emirate = z.enum(EMIRATES).safeParse(formData.get("emirate"));
  if (product.length < 2 || !category.success || !unit.success || !emirate.success) return { error: "required" };
  const quantity = Number(formData.get("quantity"));
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "invalid_quantity" };
  const neededBy = String(formData.get("needed_by") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(neededBy) || neededBy < today()) return { error: "invalid_date" };
  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "invalid_phone" };

  const { error } = await supabase.from("bulk_requests").insert({
    customer_id: user.id,
    business_name: String(formData.get("business_name") ?? "").trim().slice(0, 120) || null,
    category_id: category.data,
    product_name: product.slice(0, 120),
    quantity,
    unit: unit.data,
    needed_by: neededBy,
    emirate: emirate.data,
    fulfilment: formData.get("fulfilment") === "pickup" ? "pickup" : "delivery",
    repeats_weekly: formData.get("repeats_weekly") === "on",
    contact_phone: phone,
    note: String(formData.get("note") ?? "").trim().slice(0, 500) || null,
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/bulk");
  return { ok: true };
}

export async function closeBulkRequest(formData: FormData) {
  const supabase = await db();
  const id = uuid.safeParse(formData.get("id"));
  if (!supabase || !id.success) return;
  await supabase.from("bulk_requests").update({ status: "closed" }).eq("id", id.data).eq("status", "open");
  revalidatePath("/bulk");
}

export async function acceptBulkOffer(formData: FormData) {
  const supabase = await db();
  const id = uuid.safeParse(formData.get("offer_id"));
  if (!supabase || !id.success) return;
  await supabase.rpc("accept_bulk_offer", { p_offer_id: id.data });
  revalidatePath("/bulk");
}

/** A farm owner or worker offers to supply a bulk request. One offer per farm per request. */
export async function sendBulkOffer(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };
  const requestId = uuid.safeParse(formData.get("request_id"));
  const farmId = uuid.safeParse(formData.get("farm_id"));
  if (!requestId.success || !farmId.success) return { error: "required" };
  const price = Number(formData.get("price_aed"));
  if (!Number.isFinite(price) || price <= 0) return { error: "invalid_price" };
  const quantity = Number(formData.get("quantity"));
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "invalid_quantity" };
  const { error } = await supabase.from("bulk_offers").insert({
    request_id: requestId.data,
    farm_id: farmId.data,
    offered_by: user.id,
    price_aed: price,
    quantity,
    message: String(formData.get("message") ?? "").trim().slice(0, 500) || null,
  });
  if (error) return { error: error.code === "23505" ? "invalid_transition" : errorKey(error.message) };
  revalidatePath("/farmer/demand");
  return { ok: true };
}

export async function saveVolunteer(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };
  const name = String(formData.get("full_name") ?? "").trim();
  const availability = String(formData.get("availability") ?? "").trim();
  const emirate = z.enum(EMIRATES).safeParse(formData.get("emirate"));
  if (name.length < 2 || availability.length < 2 || !emirate.success) return { error: "required" };
  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "invalid_phone" };
  const { error } = await supabase.from("volunteers").upsert({
    user_id: user.id,
    full_name: name.slice(0, 120),
    phone,
    emirate: emirate.data,
    availability: availability.slice(0, 200),
    note: String(formData.get("note") ?? "").trim().slice(0, 500) || null,
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/volunteer");
  return { ok: true };
}

export async function withdrawVolunteer() {
  const supabase = await db();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("volunteers").delete().eq("user_id", user.id);
  revalidatePath("/volunteer");
}
