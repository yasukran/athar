import Link from "next/link";
import type { ReactNode } from "react";
import { Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export default async function GovLayout({ children }: { children: ReactNode }) {
  await requireRole("gov_admin", "/gov");
  const { t } = await getDict();
  return (
    <>
      <nav aria-label={t.gov.title} className="mb-6 flex flex-wrap gap-x-6 gap-y-2 border-b border-line pb-3 text-sm font-semibold">
        <span className="text-muted">{t.gov.title}</span>
        <Link href="/gov" className="hover:text-terra">{t.gov.overview}</Link>
        <Link href="/gov/farms" className="hover:text-terra">{t.gov.review}</Link>
      </nav>
      <div className="mb-8">
        <Notice>{t.gov.disclaimer}</Notice>
      </div>
      {children}
    </>
  );
}
