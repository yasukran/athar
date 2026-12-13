import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { I18nProvider } from "@/components/I18nProvider";
import { getDict, getTheme } from "@/lib/i18n";

export const metadata: Metadata = {
  title: { default: "Athar | أثر", template: "%s | Athar" },
  description: "A farm-to-community marketplace for the UAE, starting in Al Dhafra.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { t, lang } = await getDict();
  const theme = await getTheme();
  // The theme is known on the server (cookie), so the first paint is already
  // right. "system" sets no attribute and lets the CSS media query decide.
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} {...(theme === "system" ? {} : { "data-theme": theme })}>
      <body className="flex min-h-screen flex-col antialiased">
        <I18nProvider t={t} lang={lang}>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">
            {t.common.skip}
          </a>
          <Header />
          <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
          <Footer />
        </I18nProvider>
      </body>
    </html>
  );
}
