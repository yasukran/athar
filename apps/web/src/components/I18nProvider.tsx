"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { Dict } from "@/lib/i18n/en";
import type { Lang } from "@/lib/types";

const Ctx = createContext<{ t: Dict; lang: Lang } | null>(null);

/** Gives client components the same dictionary the server rendered with. */
export function I18nProvider({ t, lang, children }: { t: Dict; lang: Lang; children: ReactNode }) {
  return <Ctx.Provider value={{ t, lang }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
