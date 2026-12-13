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

  const link = "px-1 py-1 font-semibold hover:text-terra";
  const role = session?.profile.role;
  return (
    <header className="border-b border-line bg-surface">
      <div className="bg-primary px-4 py-1.5 text-center text-xs text-primary-ink">{t.common.demoBanner}</div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <Link href="/" className="me-auto flex items-center gap-2.5">
          <LogoMark />
          <span className="grid leading-tight">
            <span className="font-display text-2xl font-semibold text-primary">{t.common.appName}</span>
            <span className="hidden text-xs text-muted sm:inline">{t.common.tagline}</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <Link className={link} href="/marketplace">{t.nav.marketplace}</Link>
          <Link className={link} href="/farms">{t.nav.farms}</Link>
          <Link className={link} href="/marketplace?surplus=1">{t.nav.surplus}</Link>
          <Link className={link} href="/bulk">{t.bulk.nav}</Link>
          <Link className={link} href="/how-it-works">{t.nav.how}</Link>
          {role === "farmer" ? <Link className={link} href="/farmer">{t.nav.farmer}</Link> : null}
          {role === "gov_admin" ? <Link className={link} href="/gov">{t.nav.gov}</Link> : null}
        </nav>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {session ? (
            <>
              <Link className={link} href="/notifications">
                {t.nav.notifications}
                {unread > 0 ? (
                  <span className="ms-1 rounded-full bg-terra px-1.5 py-0.5 text-xs text-surface">{unread}</span>
                ) : null}
              </Link>
              <Link className={link} href="/account">{t.nav.account}</Link>
              <form action={signOut}>
                <button type="submit" className={`${link} text-muted`}>{t.nav.logout}</button>
              </form>
            </>
          ) : (
            <>
              <Link className={link} href="/auth/login">{t.nav.login}</Link>
              <Link className="border border-primary px-3 py-1.5 font-semibold text-primary hover:bg-olive-soft" href="/auth/register">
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
