import { db } from "@/lib/supabase/server";
import type { FarmHours } from "@/lib/hours";
import type { ReservationStatus, Unit } from "@/lib/types";

export type OrderView = {
  reference: string;
  status: ReservationStatus;
  fulfilment: "pickup" | "delivery";
  total_aed: number;
  created_at: string;
  customer_name: string;
  payment_status: "unpaid" | "demo_paid";
  farm_id: string;
  farm_name_en: string | null;
  farm_name_ar: string | null;
  farm_phone: string | null;
  pickup_at: string | null;
  farm_latitude: number | null;
  farm_longitude: number | null;
  farm_hours: FarmHours | null;
  mine: boolean;
  items: { name_en: string | null; name_ar: string | null; unit: Unit; quantity: number; unit_price_aed: number }[];
};

/**
 * Finds one order by its reference: the signed-in customer's own order through
 * the normal row rules, otherwise a guest order through guest_reservation().
 */
export async function orderByReference(raw: string): Promise<OrderView | null> {
  const supabase = await db();
  const reference = decodeURIComponent(raw).trim().toUpperCase();
  if (!supabase || !/^ATH-[A-Z0-9-]{6,24}$/.test(reference)) return null;
  const { data: own } = await supabase
    .from("reservations")
    .select("reference, status, fulfilment, total_aed, created_at, customer_name, payment_status, pickup_at, farms(id, name_en, name_ar, phone, latitude, longitude, open_time, close_time, open_days), reservation_items(product_name_en, product_name_ar, unit, quantity, unit_price_aed)")
    .eq("reference", reference)
    .maybeSingle();
  if (own) {
    const o = own as unknown as Omit<OrderView, "items" | "mine" | "farm_id" | "farm_name_en" | "farm_name_ar" | "farm_phone" | "farm_latitude" | "farm_longitude" | "farm_hours"> & {
      farms: { id: string; name_en: string | null; name_ar: string | null; phone: string | null; latitude: number | null; longitude: number | null } & FarmHours;
      reservation_items: { product_name_en: string | null; product_name_ar: string | null; unit: Unit; quantity: number; unit_price_aed: number }[];
    };
    return {
      ...o,
      mine: true,
      farm_id: o.farms.id,
      farm_name_en: o.farms.name_en,
      farm_name_ar: o.farms.name_ar,
      farm_phone: o.farms.phone,
      farm_latitude: o.farms.latitude,
      farm_longitude: o.farms.longitude,
      farm_hours: { open_time: o.farms.open_time, close_time: o.farms.close_time, open_days: o.farms.open_days },
      items: o.reservation_items.map((i) => ({ name_en: i.product_name_en, name_ar: i.product_name_ar, unit: i.unit, quantity: i.quantity, unit_price_aed: i.unit_price_aed })),
    };
  }
  const { data: guest } = await supabase.rpc("guest_reservation", { p_reference: reference });
  if (!guest) return null;
  const g = guest as Omit<OrderView, "mine"> & { items: OrderView["items"] | null };
  return { ...g, pickup_at: g.pickup_at ?? null, farm_latitude: g.farm_latitude ?? null, farm_longitude: g.farm_longitude ?? null, farm_hours: g.farm_hours ?? null, items: g.items ?? [], mine: false };
}
