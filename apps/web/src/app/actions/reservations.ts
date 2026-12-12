"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { normalisePhone } from "@/lib/format";
import { db } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const uuid = z.string().uuid();

/**
 * Creates a reservation through the create_reservation database function,
 * which checks stock and decrements it in one transaction.
 */
export async function createReservation(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };

  const productId = uuid.safeParse(formData.get("product_id"));
  const farmId = uuid.safeParse(formData.get("farm_id"));
  const surplusRaw = String(formData.get("surplus_listing_id") ?? "");
  const surplusId = surplusRaw ? uuid.safeParse(surplusRaw) : null;
  if (!productId.success || !farmId.success || (surplusId && !surplusId.success)) return { error: "generic" };

  const quantity = Number(formData.get("quantity"));
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "invalid_quantity" };
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) return { error: "required" };
  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "invalid_phone" };
  const fulfilment = formData.get("fulfilment") === "delivery" ? "delivery" : "pickup";
  const address = String(formData.get("address") ?? "").trim();
  if (fulfilment === "delivery" && !address) return { error: "address_required" };

  // The time field has no zone; reservations are for farms in the UAE (UTC+4).
  const pickupRaw = String(formData.get("pickup_at") ?? "");
  let pickupAt: string | null = null;
  if (fulfilment === "pickup" && pickupRaw) {
    const d = new Date(`${pickupRaw}:00+04:00`);
    if (Number.isNaN(d.getTime())) return { error: "invalid_date" };
    pickupAt = d.toISOString();
  }

  const { data, error } = await supabase.rpc("create_reservation", {
    p_farm_id: farmId.data,
    p_items: [{ product_id: productId.data, quantity, surplus_listing_id: surplusId?.data ?? null }],
    p_fulfilment: fulfilment,
    p_customer_name: name,
    p_customer_phone: phone,
    p_pickup_at: pickupAt,
    p_delivery_address: fulfilment === "delivery" ? address : null,
    p_note: String(formData.get("note") ?? "").slice(0, 500),
  });
  if (error) return { error: errorKey(error.message) };

  revalidatePath("/marketplace");
  redirect(`/account/reservations?ok=${encodeURIComponent((data as { reference: string }).reference)}`);
}

/** Status changes for both sides. The database decides which transitions each party may make. */
export async function setReservationStatus(formData: FormData) {
  const supabase = await db();
  if (!supabase) return;
  const id = uuid.safeParse(formData.get("id"));
  const status = z
    .enum(["accepted", "rejected", "preparing", "ready", "completed", "cancelled"])
    .safeParse(formData.get("status"));
  if (!id.success || !status.success) return;
  await supabase.rpc("update_reservation_status", { p_reservation_id: id.data, p_status: status.data });
  revalidatePath("/farmer/orders");
  revalidatePath("/account/reservations");
}
