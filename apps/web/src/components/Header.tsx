import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { LogoMark } from "@/components/art";
import { LangSwitch, ThemeSwitch } from "@/components/HeaderControls";
import { getSession } from "@/lib/auth";
import { getDict, getTheme } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export async function Header() {
  const { t } = await getDict();
  const theme = await getTheme();
  const session = await getSession();

  let unread = 0;
  if (session) {
    const supabase = await db();
    const { count } = await supabase!
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.userId)
      .is("read_at", null);
    unread = count ?? 0;
  }

  const link = "whitespace-nowrap rounded-full px-3 py-1.5 font-semibold text-ink/80 hover:bg-surface-2 hover:text-ink";
  const role = session?.profile.role;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
      <div className="bg-primary px-4 py-1 text-center text-xs text-primary-ink">{t.common.demoBanner}</div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href="/" className="flex items-center gap-1.5 text-primary">
          <LogoMark />
          <span className="font-display text-2xl font-bold tracking-tight text-primary">{t.common.appName}</span>
        </Link>
        <nav aria-label="Main" className="no-scrollbar order-3 -mx-1 flex w-full items-center gap-0.5 overflow-x-auto text-sm lg:order-none lg:mx-2 lg:w-auto">
          <Link className={link} href="/marketplace">{t.nav.marketplace}</Link>
          <Link className={link} href="/farms">{t.nav.farms}</Link>
          <Link className={link} href="/visit">{t.visit.nav}</Link>
          <Link className={`${link} !text-terra`} href="/marketplace?surplus=1">{t.nav.surplus}</Link>
          <Link className={link} href="/bulk">{t.bulk.nav}</Link>
          <Link className={link} href="/volunteer">{t.volunteer.nav}</Link>
          <Link className={link} href="/how-it-works">{t.nav.how}</Link>
          {role === "farmer" ? <Link className={`${link} !text-primary`} href="/farmer">{t.nav.farmer}</Link> : null}
          {role === "gov_admin" ? <Link className={`${link} !text-primary`} href="/gov">{t.nav.gov}</Link> : null}
        </nav>
        <div className="ms-auto flex items-center gap-1.5 text-sm">
          {session ? (
            <>
              <Link className={link} href="/notifications">
                {t.nav.notifications}
                {unread > 0 ? (
                  <span className="ms-1 rounded-full bg-terra px-1.5 py-0.5 text-xs text-white">{unread}</span>
                ) : null}
              </Link>
              <Link className={link} href="/account">{t.nav.account}</Link>
              <form action={signOut}>
                <button type="submit" className={`${link} !text-muted`}>{t.nav.logout}</button>
              </form>
            </>
          ) : (
            <>
              <Link className={link} href="/auth/login">{t.nav.login}</Link>
              <Link className="whitespace-nowrap rounded-full bg-primary px-4 py-1.5 font-semibold text-primary-ink hover:opacity-90" href="/auth/register">
                {t.nav.register}
              </Link>
            </>
          )}
          <LangSwitch />
          <ThemeSwitch initial={theme} />
        </div>
      </div>
    </header>
  );
}
