import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types";

export type Session = { userId: string; email: string; profile: Profile };

/** The signed-in user and their profile, verified with Supabase on every request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await db();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role, language, theme, notify_in_app, notify_email, notify_push")
    .eq("id", user.id)
    .single();
  if (!profile) return null;
  return { userId: user.id, email: user.email ?? "", profile: profile as Profile };
});

export async function requireUser(next: string): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** Page-level role check. The database enforces the same rule through RLS and function checks. */
export async function requireRole(role: Role, next: string): Promise<Session> {
  const session = await requireUser(next);
  if (session.profile.role !== role) redirect("/");
  return session;
}

/** Maps database and auth error messages to translation keys in `errors`. */
const KNOWN = [
  "duplicate_report", "pickup_slot_required", "pickup_slot_full", "pickup_slot_invalid", "own_resource", "booking_conflict", "invalid_dates", "outside_availability", "already_requested", "resource_unavailable", "farmers_only",
  "not_authenticated", "forbidden", "insufficient_stock", "product_unavailable", "farm_unavailable",
  "invalid_quantity", "whole_units_only", "delivery_unavailable", "pickup_unavailable", "address_required",
  "pickup_in_past", "own_farm", "invalid_transition", "reason_required", "farm_not_submittable", "out_of_scope", "user_not_found", "cannot_change_owner", "invalid_role", "offer_not_found",
];
export function errorKey(message: string | undefined | null): string {
  const m = (message ?? "").toLowerCase();
  const hit = KNOWN.find((k) => m.includes(k));
  if (hit) return hit;
  if (m.includes("invalid login")) return "invalid_credentials";
  if (m.includes("email not confirmed")) return "email_not_confirmed";
  if (m.includes("row-level security") || m.includes("permission denied")) return "forbidden";
  return "generic";
}
