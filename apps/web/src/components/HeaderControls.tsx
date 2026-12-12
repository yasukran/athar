"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { savePreferences } from "@/app/actions/prefs";
import { useI18n } from "@/components/I18nProvider";
import type { Theme } from "@/lib/types";

/** Applies the theme immediately (no reload), then saves it to a cookie and, when signed in, the profile. */
export function ThemeSwitch({ initial }: { initial: Theme }) {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>(initial);
  const options: { value: Theme; label: string }[] = [
    { value: "light", label: t.nav.themeLight },
    { value: "dark", label: t.nav.themeDark },
    { value: "system", label: t.nav.themeSystem },
  ];

  function choose(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    if (next === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", next);
    void savePreferences({ theme: next });
  }

  return (
    <div role="group" aria-label={t.nav.theme} className="inline-flex border border-line text-xs">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={theme === o.value}
          onClick={() => choose(o.value)}
          className={`px-2.5 py-1.5 font-semibold ${theme === o.value ? "bg-primary text-primary-ink" : "text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Switches language in place: the page stays where it is and the server re-renders it in the new language. */
export function LangSwitch() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = lang === "en" ? "ar" : "en";
  return (
    <button
      type="button"
      lang={next}
      aria-label={t.nav.language}
      disabled={pending}
      onClick={() =>
        start(async () => {
          await savePreferences({ language: next });
          router.refresh();
        })
      }
      className="border border-line px-2.5 py-1.5 text-xs font-semibold hover:border-primary"
    >
      {next === "ar" ? "العربية" : "EN"}
    </button>
  );
}
