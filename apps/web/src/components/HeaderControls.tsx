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

  // One compact button that steps through light, dark and system.
  const order: Theme[] = ["light", "dark", "system"];
  const current = options.find((o) => o.value === theme) ?? options[2];
  const icon = {
    light: <path d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />,
    dark: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
    system: <path d="M4 5h16v11H4zM9 20h6m-3-4v4" />,
  }[theme];
  return (
    <button
      type="button"
      aria-label={`${t.nav.theme}: ${current.label}`}
      title={`${t.nav.theme}: ${current.label}`}
      onClick={() => choose(order[(order.indexOf(theme) + 1) % order.length])}
      className="grid h-9 w-9 place-items-center rounded-full border border-line text-ink hover:border-primary hover:text-primary"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icon}
      </svg>
    </button>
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
      className="h-9 rounded-full border border-line px-3 text-xs font-semibold hover:border-primary hover:text-primary"
    >
      {next === "ar" ? "العربية" : "EN"}
    </button>
  );
}
