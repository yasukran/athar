"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { UNITS, type ActionState } from "@/lib/types";

const uuid = z.string().uuid();
const optional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
const WHOLE_UNITS = ["box", "bunch", "piece", "jar"];

export async function saveProduct(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };

  const farmId = uuid.safeParse(formData.get("farm_id"));
  const unit = z.enum(UNITS).safeParse(formData.get("unit"));
  const category = z.string().regex(/^[a-z][a-z0-9_]*$/).safeParse(formData.get("category_id"));
  if (!farmId.success || !unit.success || !category.success) return { error: "required" };

  const nameEn = optional(formData.get("name_en"));
  const nameAr = optional(formData.get("name_ar"));
  if (!nameEn && !nameAr) return { error: "name_required" };
  const price = Number(formData.get("price_aed"));
  if (!Number.isFinite(price) || price <= 0 || price > 100000) return { error: "invalid_price" };
  const quantity = Number(formData.get("quantity_available"));
  if (!Number.isFinite(quantity) || quantity < 0) return { error: "invalid_quantity" };
  if (WHOLE_UNITS.includes(unit.data) && !Number.isInteger(quantity)) return { error: "whole_units_only" };

  const seasonal = formData.get("is_seasonal") === "on";
  const month = (key: string) => {
    const n = Number(formData.get(key));
    return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
  };
  const seasonStart = seasonal ? month("season_start_month") : null;
  const seasonEnd = seasonal ? month("season_end_month") : null;
  if (seasonal && (!seasonStart || !seasonEnd)) return { error: "season_required" };
  const from = optional(formData.get("available_from"));
  const until = optional(formData.get("available_until"));
  if (from && until && from > until) return { error: "invalid_date" };

  const row = {
    farm_id: farmId.data,
    category_id: category.data,
    name_en: nameEn?.slice(0, 120) ?? null,
    name_ar: nameAr?.slice(0, 120) ?? null,
    description_en: optional(formData.get("description_en"))?.slice(0, 2000) ?? null,
    description_ar: optional(formData.get("description_ar"))?.slice(0, 2000) ?? null,
    unit: unit.data,
    price_aed: price,
    quantity_available: quantity,
    is_seasonal: seasonal,
    season_start_month: seasonStart,
    season_end_month: seasonEnd,
    available_from: from,
    available_until: until,
  };

  const id = optional(formData.get("id"));
  if (id) {
    // Restocking a sold-out product puts it back on sale.
    const { data: current } = await supabase.from("products").select("status").eq("id", id).single();
    const status = current?.status === "sold_out" && quantity > 0 ? { status: "active" } : {};
    const { error } = await supabase.from("products").update({ ...row, ...status }).eq("id", id);
    if (error) return { error: errorKey(error.message) };
    revalidatePath("/farmer/products");
    return { ok: true };
  }
  const { data, error } = await supabase
    .from("products")
    .insert({ ...row, status: quantity > 0 ? "active" : "sold_out" })
    .select("id")
    .single();
  if (error || !data) return { error: errorKey(error?.message) };
  redirect(`/farmer/products/${data.id}`);
}

/** Pause, resume, mark sold out or archive. Archiving also hides the listing (soft delete). */
export async function setProductStatus(formData: FormData) {
  const supabase = await db();
  if (!supabase) return;
  const id = uuid.safeParse(formData.get("id"));
  const status = z.enum(["active", "paused", "sold_out", "archived"]).safeParse(formData.get("status"));
  if (!id.success || !status.success) return;
  await supabase
    .from("products")
    .update({ status: status.data, ...(status.data === "archived" ? { deleted_at: new Date().toISOString() } : {}) })
    .eq("id", id.data);
  revalidatePath("/farmer/products");
}

export async function addProductImage(productId: string, farmId: string, path: string) {
  const supabase = await db();
  if (!supabase || !uuid.safeParse(productId).success || !path.startsWith(`${farmId}/`)) return;
  await supabase.from("product_images").insert({ product_id: productId, path });
  revalidatePath(`/farmer/products/${productId}`);
}

export async function declareSurplus(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const productId = uuid.safeParse(formData.get("product_id"));
  if (!productId.success) return { error: "required" };
  const quantity = Number(formData.get("quantity"));
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "invalid_quantity" };
  const price = Number(formData.get("price_aed"));
  if (!Number.isFinite(price) || price <= 0) return { error: "invalid_price" };
  const untilRaw = String(formData.get("available_until") ?? "");
  const until = new Date(`${untilRaw}:00+04:00`);
  if (!untilRaw || Number.isNaN(until.getTime()) || until.getTime() <= Date.now()) return { error: "invalid_date" };

  const { data: product } = await supabase.from("products").select("farm_id, unit").eq("id", productId.data).single();
  if (!product) return { error: "product_unavailable" };
  if (WHOLE_UNITS.includes(product.unit) && !Number.isInteger(quantity)) return { error: "whole_units_only" };

  const { error } = await supabase.from("surplus_listings").insert({
    product_id: productId.data,
    farm_id: product.farm_id,
    quantity_declared: quantity,
    quantity_remaining: quantity,
    price_aed: price,
    available_until: until.toISOString(),
    note: optional(formData.get("note"))?.slice(0, 500) ?? null,
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/farmer/surplus");
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function withdrawSurplus(formData: FormData) {
  const supabase = await db();
  if (!supabase) return;
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return;
  await supabase.from("surplus_listings").update({ status: "withdrawn" }).eq("id", id.data).eq("status", "active");
  revalidatePath("/farmer/surplus");
}

export async function toggleSaveProduct(formData: FormData) {
  const supabase = await db();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const productId = uuid.safeParse(formData.get("product_id"));
  if (!productId.success) return;
  if (!user) redirect(`/auth/login?next=/products/${productId.data}`);
  if (formData.get("saved") === "1") {
    await supabase.from("saved_products").delete().eq("user_id", user.id).eq("product_id", productId.data);
  } else {
    await supabase.from("saved_products").insert({ user_id: user.id, product_id: productId.data });
  }
  revalidatePath(`/products/${productId.data}`);
  revalidatePath("/account/saved");
}
