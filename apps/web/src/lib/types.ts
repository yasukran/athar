export type Lang = "en" | "ar";
export type Theme = "light" | "dark" | "system";
export type Role = "customer" | "farmer" | "gov_admin";
export type Emirate = "AUH" | "DXB" | "SHJ" | "AJM" | "UAQ" | "RAK" | "FUJ";
export type Unit = "kg" | "g" | "box" | "bunch" | "piece" | "litre" | "jar";
export type FarmStatus = "draft" | "pending" | "verified" | "rejected" | "suspended";
export type ProductStatus = "active" | "paused" | "sold_out" | "archived";
export type ReservationStatus = "pending" | "accepted" | "rejected" | "preparing" | "ready" | "completed" | "cancelled";

export const EMIRATES: Emirate[] = ["AUH", "DXB", "SHJ", "AJM", "UAQ", "RAK", "FUJ"];
export const UNITS: Unit[] = ["kg", "g", "box", "bunch", "piece", "litre", "jar"];
export const FARM_TYPES = ["date_palm", "open_field", "greenhouse", "hydroponic", "apiary", "mixed", "other"] as const;

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  language: Lang;
  theme: Theme;
  notify_in_app: boolean;
  notify_email: boolean;
  notify_push: boolean;
};

export type Region = { id: number; emirate: Emirate; name_en: string; name_ar: string; is_pilot: boolean };
export type Category = { id: string; name_en: string; name_ar: string };

/** Row returned by the search_products database function. */
export type ProductRow = {
  id: string;
  name_en: string | null;
  name_ar: string | null;
  unit: Unit;
  price_aed: number;
  quantity_available: number;
  category_id: string;
  is_seasonal: boolean;
  status: ProductStatus;
  created_at: string;
  is_demo: boolean;
  image_path: string | null;
  farm_id: string;
  farm_name_en: string | null;
  farm_name_ar: string | null;
  emirate: Emirate;
  region_en: string | null;
  region_ar: string | null;
  surplus_id: string | null;
  surplus_price_aed: number | null;
  surplus_remaining: number | null;
  surplus_until: string | null;
  distance_km: number | null;
  total_count: number;
};

export type FarmRow = {
  id: string;
  name_en: string | null;
  name_ar: string | null;
  description_en: string | null;
  description_ar: string | null;
  owner_name: string;
  phone: string;
  emirate: Emirate;
  region_id: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  farm_type: (typeof FARM_TYPES)[number];
  size_hectares: number | null;
  crops: string[];
  practices: string[];
  offers_pickup: boolean;
  offers_delivery: boolean;
  open_time?: string;
  close_time?: string;
  open_days?: number[];
  pickup_slot_capacity?: number;
  cover_image_path: string | null;
  status: FarmStatus;
  is_demo: boolean;
  regions?: { name_en: string; name_ar: string } | null;
};

export type ActionState = { error?: string; ok?: boolean } | null;
