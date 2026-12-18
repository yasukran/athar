"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { normalisePhone } from "@/lib/format";
import { db } from "@/lib/supabase/server";
import { EMIRATES, FARM_TYPES, type ActionState } from "@/lib/types";

const text = (max: number) => z.string().trim().max(max);
const optional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,،]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);

const farmSchema = z.object({
  name_en: text(120).nullable(),
  name_ar: text(120).nullable(),
  owner_name: text(120).min(2),
  emirate: z.enum(EMIRATES),
  region_id: z.number().int().positive().nullable(),
  address: text(300).nullable(),
  latitude: z.number().min(22.4).max(26.5).nullable(),
  longitude: z.number().min(51).max(56.7).nullable(),
  description_en: text(2000).nullable(),
  description_ar: text(2000).nullable(),
  farm_type: z.enum(FARM_TYPES),
  size_hectares: z.number().positive().nullable(),
});

/** Creates a farm (as a draft) or updates one the user is a member of. RLS enforces both. */
export async function saveFarm(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const numberOrNull = (key: string) => {
    const s = optional(formData.get(key));
    return s === null ? null : Number(s);
  };
  const lat = numberOrNull("latitude");
  const lng = numberOrNull("longitude");
  if ((lat === null) !== (lng === null) || Number.isNaN(lat) || Number.isNaN(lng)) return { error: "invalid_coords" };

  const parsed = farmSchema.safeParse({
    name_en: optional(formData.get("name_en")),
    name_ar: optional(formData.get("name_ar")),
    owner_name: String(formData.get("owner_name") ?? ""),
    emirate: formData.get("emirate"),
    region_id: numberOrNull("region_id"),
    address: optional(formData.get("address")),
    latitude: lat,
    longitude: lng,
    description_en: optional(formData.get("description_en")),
    description_ar: optional(formData.get("description_ar")),
    farm_type: formData.get("farm_type"),
    size_hectares: numberOrNull("size_hectares"),
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { error: field === "latitude" || field === "longitude" ? "invalid_coords" : "required" };
  }
  if (!parsed.data.name_en && !parsed.data.name_ar) return { error: "name_required" };
  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "invalid_phone" };
  const offersPickup = formData.get("offers_pickup") === "on";
  const offersDelivery = formData.get("offers_delivery") === "on";
  if (!offersPickup && !offersDelivery) return { error: "fulfilment_required" };

  const time = (v: FormDataEntryValue | null, fallback: string) => (/^\d{2}:\d{2}/.test(String(v ?? "")) ? `${String(v).slice(0, 2)}:00` : fallback);
  const openTime = time(formData.get("open_time"), "08:00");
  const closeTime = time(formData.get("close_time"), "18:00");
  const openDays = [...new Set(formData.getAll("open_days").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (closeTime <= openTime || openDays.length === 0) return { error: "required" };
  const capacity = Math.min(100, Math.max(1, Math.round(Number(formData.get("pickup_slot_capacity")) || 4)));

  const row = {
    ...parsed.data,
    phone,
    open_time: openTime,
    close_time: closeTime,
    open_days: openDays,
    pickup_slot_capacity: capacity,
    crops: list(formData.get("crops")),
    practices: list(formData.get("practices")),
    offers_pickup: offersPickup,
    offers_delivery: offersDelivery,
  };

  const id = optional(formData.get("id"));
  if (id) {
    const { error } = await supabase.from("farms").update(row).eq("id", id);
    if (error) return { error: errorKey(error.message) };
    revalidatePath(`/farmer/farms/${id}`);
    return { ok: true };
  }
  const { data, error } = await supabase.from("farms").insert({ ...row, owner_id: user.id }).select("id").single();
  if (error || !data) return { error: errorKey(error?.message) };
  redirect(`/farmer/farms/${data.id}`);
}

export async function submitVerification(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = z.string().uuid().safeParse(formData.get("farm_id"));
  if (!id.success) return { error: "generic" };
  const { error } = await supabase.rpc("submit_farm_for_verification", {
    p_farm_id: id.data,
    p_licence_number: String(formData.get("licence_number") ?? "").slice(0, 60),
    p_note: String(formData.get("note") ?? "").slice(0, 1000),
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath(`/farmer/farms/${id.data}`);
  return { ok: true };
}

export async function addCertification(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = z.string().uuid().safeParse(formData.get("farm_id"));
  const name = String(formData.get("name") ?? "").trim();
  if (!id.success || name.length < 2) return { error: "required" };
  const { error } = await supabase.from("farm_certifications").insert({
    farm_id: id.data,
    name: name.slice(0, 160),
    issuer: optional(formData.get("issuer"))?.slice(0, 160) ?? null,
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath(`/farmer/farms/${id.data}`);
  return { ok: true };
}

/** Called after the browser has uploaded a photo to storage; records it against the farm. */
export async function addFarmImage(farmId: string, path: string) {
  const supabase = await db();
  if (!supabase || !z.string().uuid().safeParse(farmId).success || !path.startsWith(`${farmId}/`)) return;
  await supabase.from("farm_images").insert({ farm_id: farmId, path });
  await supabase.from("farms").update({ cover_image_path: path }).eq("id", farmId).is("cover_image_path", null);
  revalidatePath(`/farmer/farms/${farmId}`);
}

export async function toggleFollowFarm(formData: FormData) {
  const supabase = await db();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const farmId = z.string().uuid().safeParse(formData.get("farm_id"));
  if (!farmId.success) return;
  if (!user) redirect(`/auth/login?next=/farms/${farmId.data}`);
  if (formData.get("following") === "1") {
    await supabase.from("saved_farms").delete().eq("user_id", user.id).eq("farm_id", farmId.data);
  } else {
    await supabase.from("saved_farms").insert({ user_id: user.id, farm_id: farmId.data });
  }
  revalidatePath(`/farms/${farmId.data}`);
  revalidatePath("/account/saved");
}

/** Owner adds someone (by their account email) as a worker or driver. The database checks ownership. */
export async function addTeamMember(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const farmId = z.string().uuid().safeParse(formData.get("farm_id"));
  const email = z.string().trim().email().safeParse(formData.get("email"));
  const role = z.enum(["worker", "driver"]).safeParse(formData.get("role"));
  if (!farmId.success) return { error: "generic" };
  if (!email.success) return { error: "invalid_email" };
  if (!role.success) return { error: "invalid_role" };
  const { error } = await supabase.rpc("add_farm_member", { p_farm_id: farmId.data, p_email: email.data, p_role: role.data });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/farmer/team");
  return { ok: true };
}

export async function removeTeamMember(formData: FormData) {
  const supabase = await db();
  if (!supabase) return;
  const farmId = z.string().uuid().safeParse(formData.get("farm_id"));
  const userId = z.string().uuid().safeParse(formData.get("user_id"));
  if (!farmId.success || !userId.success) return;
  await supabase.rpc("remove_farm_member", { p_farm_id: farmId.data, p_user_id: userId.data });
  revalidatePath("/farmer/team");
}
