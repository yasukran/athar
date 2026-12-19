import Link from "next/link";
import { getDict } from "@/lib/i18n";

export async function Footer() {
  const { t, lang } = await getDict();
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-2 px-4 py-8 text-sm text-muted sm:px-6">
        <p className="font-display text-lg text-ink">{t.common.appName}</p>
        <p className="max-w-prose">{t.footer.about}</p>
        <p className="max-w-prose">{t.footer.planned}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-bg p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/partners/al-naboodah.png" alt="Al Naboodah" width={150} height={72} className="h-[72px] w-auto rounded-[10px] bg-white p-1.5" />
          <p className="text-sm text-ink"><span className="font-semibold">{lang === "ar" ? "بدعم من مجموعة النابودة" : "Supported by Al Naboodah Group"}</span><br /><span className="text-muted">{lang === "ar" ? "خطاب دعم موقّع لمبادرة أثر الطلابية." : "Signed letter of support for the Athar student initiative."}</span></p>
        </div>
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
