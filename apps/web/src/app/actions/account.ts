"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { normalisePhone } from "@/lib/format";
import { db } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

export async function saveProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const fullName = String(formData.get("full_name") ?? "").trim();
  if (fullName.length < 2 || fullName.length > 120) return { error: "required" };
  const phoneRaw = String(formData.get("phone") ?? "").trim();
  const phone = phoneRaw ? normalisePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "invalid_phone" };

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone,
      notify_in_app: formData.get("notify_in_app") === "on",
      notify_email: formData.get("notify_email") === "on",
      notify_push: formData.get("notify_push") === "on",
    })
    .eq("id", user.id);
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/account");
  return { ok: true };
}

/** A customer can become a farmer. Nothing here can grant the government role. */
export async function becomeFarmer() {
  const supabase = await db();
  if (!supabase) return;
  await supabase.rpc("become_farmer");
  redirect("/farmer");
}

export async function markAllNotificationsRead() {
  const supabase = await db();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/notifications");
}

const uuid = z.string().uuid();

export async function reviewFarm(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = uuid.safeParse(formData.get("request_id"));
  if (!id.success) return { error: "generic" };
  const { error } = await supabase.rpc("review_farm", {
    p_request_id: id.data,
    p_approve: formData.get("decision") === "approve",
    p_note: String(formData.get("note") ?? "").slice(0, 1000),
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/gov/farms");
  return { ok: true };
}

export async function suspendFarm(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const id = uuid.safeParse(formData.get("farm_id"));
  if (!id.success) return { error: "generic" };
  const { error } = await supabase.rpc("set_farm_suspended", {
    p_farm_id: id.data,
    p_suspend: formData.get("suspend") === "1",
    p_reason: String(formData.get("reason") ?? ""),
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/gov/farms");
  return { ok: true };
}
