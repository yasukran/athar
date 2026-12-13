import { cache } from "react";
import { db } from "@/lib/supabase/server";
import type { Category, Emirate, ProductRow, Region } from "@/lib/types";

/** Regions and categories change rarely; one read per request is shared by every component. */
export const getReference = cache(async (): Promise<{ regions: Region[]; categories: Category[] }> => {
  const supabase = await db();
  if (!supabase) return { regions: [], categories: [] };
  const [regions, categories] = await Promise.all([
    supabase.from("regions").select("id, emirate, name_en, name_ar, is_pilot").order("emirate").order("name_en"),
    supabase.from("product_categories").select("id, name_en, name_ar").order("sort_order"),
  ]);
  return { regions: (regions.data ?? []) as Region[], categories: (categories.data ?? []) as Category[] };
});

export type SearchParams = {
  query?: string;
  emirate?: Emirate;
  regionId?: number;
  category?: string;
  surplusOnly?: boolean;
  inSeason?: boolean;
  includeSoldOut?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: "recent" | "price_asc" | "price_desc" | "nearest";
  lat?: number;
  lng?: number;
  limit?: number;
  offset?: number;
};

/** Marketplace search. All filtering, sorting and paging happens in the database. */
export async function searchProducts(p: SearchParams): Promise<ProductRow[]> {
  const supabase = await db();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("search_products", {
    p_query: p.query ?? null,
    p_emirate: p.emirate ?? null,
    p_region_id: p.regionId ?? null,
    p_category: p.category ?? null,
    p_surplus_only: p.surplusOnly ?? false,
    p_in_season: p.inSeason ?? false,
    p_in_stock: !(p.includeSoldOut ?? false),
    p_min_price: p.minPrice ?? null,
    p_max_price: p.maxPrice ?? null,
    p_sort: p.sort ?? "recent",
    p_lat: p.lat ?? null,
    p_lng: p.lng ?? null,
    p_limit: p.limit ?? 24,
    p_offset: p.offset ?? 0,
  });
  if (error) {
    console.error("search_products failed:", error.message);
    return [];
  }
  return (data ?? []) as ProductRow[];
}

export type FarmTier = "owner" | "worker" | "driver";
export type MyFarm = {
  id: string;
  name_en: string | null;
  name_ar: string | null;
  status: string;
  emirate: Emirate;
  is_demo: boolean;
  deleted_at: string | null;
  /** The signed-in user's tier on this farm. */
  tier: FarmTier;
};

/** Farms the signed-in user belongs to, with their tier on each. Pass tiers to keep only some. */
export async function myFarms(tiers?: FarmTier[]): Promise<MyFarm[]> {
  const supabase = await db();
  if (!supabase) return [];
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("farm_members")
    .select("member_role, farms(id, name_en, name_ar, status, emirate, is_demo, deleted_at)")
    .eq("user_id", user.id);
  type Row = { member_role: FarmTier; farms: Omit<MyFarm, "tier"> | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.farms && !r.farms.deleted_at)
    .map((r) => ({ ...r.farms!, tier: r.member_role }))
    .filter((f) => !tiers || tiers.includes(f.tier));
}
