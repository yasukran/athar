import type { Emirate } from "@/lib/types";

export const RESOURCE_CATEGORIES = ["machinery", "tools", "irrigation", "storage", "transport", "supplies", "other"] as const;
export const RESOURCE_TYPES = ["rent", "lend", "exchange", "sell"] as const;
export const PRICE_UNITS = ["day", "week", "month", "total"] as const;
export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export type PriceUnit = (typeof PRICE_UNITS)[number];
export type RequestStatus = "pending" | "accepted" | "rejected" | "completed" | "cancelled";

export type Resource = {
  id: string;
  farm_id: string;
  name: string;
  name_ar: string | null;
  description: string;
  category: ResourceCategory;
  transaction_type: ResourceType;
  price_aed: number | null;
  price_unit: PriceUnit | null;
  emirate: Emirate;
  location_note: string | null;
  image_path: string | null;
  available_from: string | null;
  available_to: string | null;
  status: "active" | "paused" | "archived";
  is_demo: boolean;
  created_at: string;
  farms: { name_en: string | null; name_ar: string | null; status: string } | null;
};
export const RESOURCE_SELECT =
  "id, farm_id, name, name_ar, description, category, transaction_type, price_aed, price_unit, emirate, location_note, image_path, available_from, available_to, status, is_demo, created_at, farms(name_en, name_ar, status)";
