"use server";
import { cookies } from "next/headers";
import { LANG_COOKIE, PREF_COOKIE_OPTIONS, THEME_COOKIE } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { Lang, Theme } from "@/lib/types";

/**
 * Saves language and/or theme. Each is stored independently: in a cookie (so
 * the first paint is right, signed in or not) and in the user's profile (so the
 * choice follows them to other devices and the mobile app).
 */
export async function savePreferences(input: { language?: Lang; theme?: Theme }) {
  const store = await cookies();
  const patch: { language?: Lang; theme?: Theme } = {};
  if (input.language === "en" || input.language === "ar") {
    store.set(LANG_COOKIE, input.language, PREF_COOKIE_OPTIONS);
    patch.language = input.language;
  }
  if (input.theme === "light" || input.theme === "dark" || input.theme === "system") {
    store.set(THEME_COOKIE, input.theme, PREF_COOKIE_OPTIONS);
    patch.theme = input.theme;
  }
  if (Object.keys(patch).length === 0) return;
  const supabase = await db();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await supabase.from("profiles").update(patch).eq("id", user.id);
}
