"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorKey } from "@/lib/auth";
import { env } from "@/lib/env";
import { getLang, LANG_COOKIE, PREF_COOKIE_OPTIONS, THEME_COOKIE } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

/** Only same-site paths are accepted as a post-login destination. */
function safeNext(value: FormDataEntryValue | null, fallback: string) {
  const s = typeof value === "string" ? value : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.includes("\\") ? s : fallback;
}

const credentials = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(200),
});

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "required" };

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: errorKey(error?.message) === "generic" ? "invalid_credentials" : errorKey(error?.message) };

  // Bring the saved language and theme onto this device.
  const { data: profile } = await supabase.from("profiles").select("role, language, theme").eq("id", data.user.id).single();
  const store = await cookies();
  if (profile?.language) store.set(LANG_COOKIE, profile.language, PREF_COOKIE_OPTIONS);
  if (profile?.theme) store.set(THEME_COOKIE, profile.theme, PREF_COOKIE_OPTIONS);

  const home = profile?.role === "farmer" ? "/farmer" : profile?.role === "gov_admin" ? "/gov" : "/marketplace";
  redirect(safeNext(formData.get("next"), home));
}

export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const fullName = String(formData.get("full_name") ?? "").trim();
  if (fullName.length < 2) return { error: "required" };
  const parsed = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.path[0] === "email" ? "invalid_email" : "weak_password" };
  }
  // The database trigger accepts only 'customer' or 'farmer' here.
  const role = formData.get("role") === "farmer" ? "farmer" : "customer";
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      data: { full_name: fullName, role, language: await getLang() },
      emailRedirectTo: `${env.siteUrl}/auth/callback`,
    },
  });
  if (error) return { error: errorKey(error.message) };
  if (data.session) redirect(role === "farmer" ? "/farmer" : "/marketplace");
  return { ok: true };
}

export async function signOut() {
  const supabase = await db();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}

export async function requestPasswordReset(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const email = z.string().trim().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "invalid_email" };
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${env.siteUrl}/auth/callback?next=/auth/update-password`,
  });
  // Same answer whether or not the account exists.
  return { ok: true };
}

export async function updatePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await db();
  if (!supabase) return { error: "not_configured" };
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "weak_password" };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: errorKey(error.message) === "generic" ? "not_authenticated" : errorKey(error.message) };
  return { ok: true };
}
