import Link from "next/link";
import { getDict } from "@/lib/i18n";

export async function Footer() {
  const { t } = await getDict();
  return (
    <footer className="mt-12 border-t border-line bg-surface">
      <div className="khoos" aria-hidden="true" />
      <div className="mx-auto grid max-w-6xl gap-2 px-4 py-8 text-sm text-muted sm:px-6">
        <p className="font-display text-lg text-ink">{t.common.appName}</p>
        <p className="max-w-prose">{t.footer.about}</p>
        <p className="max-w-prose">{t.footer.planned}</p>
        <p className="flex flex-wrap gap-x-5 gap-y-1 pt-2">
          <Link href="/how-it-works" className="underline underline-offset-4 hover:text-ink">{t.nav.how}</Link>
          <Link href="/bulk" className="underline underline-offset-4 hover:text-ink">{t.bulk.nav}</Link>
          <Link href="/volunteer" className="underline underline-offset-4 hover:text-ink">{t.volunteer.nav}</Link>
          <Link href="/credits" className="underline underline-offset-4 hover:text-ink">{t.footer.credits}</Link>
        </p>
      </div>
    </footer>
  );
}
