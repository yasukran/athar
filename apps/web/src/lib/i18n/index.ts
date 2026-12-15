import { cookies, headers } from "next/headers";
import { cache } from "react";
import type { Lang, Theme } from "@/lib/types";
import { ar } from "./ar";
import { en, type Dict } from "./en";

export const LANG_COOKIE = "athar_lang";
export const THEME_COOKIE = "athar_theme";
export const PREF_COOKIE_OPTIONS = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };

const dictionaries: Record<Lang, Dict> = { en, ar };

/** Saved choice first; otherwise the browser's preferred language. */
export const getLang = cache(async (): Promise<Lang> => {
  const saved = (await cookies()).get(LANG_COOKIE)?.value;
  if (saved === "ar" || saved === "en") return saved;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*ar\b/i.test(accept) ? "ar" : "en";
});

export const getTheme = cache(async (): Promise<Theme> => {
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  // Light is the default; "system" is only used when someone picks it.
  return saved === "dark" || saved === "system" ? saved : "light";
});

export async function getDict(): Promise<{ t: Dict; lang: Lang }> {
  const lang = await getLang();
  return { t: dictionaries[lang], lang };
}

export function dictFor(lang: Lang): Dict {
  return dictionaries[lang];
}
