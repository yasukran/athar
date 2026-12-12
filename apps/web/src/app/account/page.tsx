import type { Metadata } from "next";
import Link from "next/link";
import { becomeFarmer, saveProfile } from "@/app/actions/account";
import { ActionForm } from "@/components/ActionForm";
import { LangSwitch, ThemeSwitch } from "@/components/HeaderControls";
import { btn, Field, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDict, getTheme } from "@/lib/i18n";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const session = await requireUser("/account");
  const { t } = await getDict();
  const theme = await getTheme();
  const p = session.profile;
  return (
    <>
      <PageHeader
        title={t.account.title}
        lead={session.email}
        actions={
          <>
            <Link href="/account/reservations" className={btn("outline", "sm")}>{t.account.reservations}</Link>
            <Link href="/account/saved" className={btn("outline", "sm")}>{t.account.saved}</Link>
          </>
        }
      />
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="border border-line bg-surface p-6">
          <h2 className="mb-4 text-xl">{t.account.profile}</h2>
          <ActionForm action={saveProfile} submitLabel={t.common.save}>
            <Field label={t.auth.fullName} htmlFor="full_name">
              <input id="full_name" name="full_name" required minLength={2} maxLength={120} defaultValue={p.full_name} className="field-input" />
            </Field>
            <Field label={`${t.account.phone} (${t.common.optional})`} htmlFor="phone" hint={t.product.phoneHint}>
              <input id="phone" name="phone" type="tel" defaultValue={p.phone ?? ""} className="field-input" dir="ltr" />
            </Field>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">{t.nav.notifications}</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="notify_in_app" defaultChecked={p.notify_in_app} /> {t.account.notifInApp}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="notify_email" defaultChecked={p.notify_email} /> {t.account.notifEmail}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="notify_push" defaultChecked={p.notify_push} /> {t.account.notifPush}
              </label>
              <p className="text-xs text-muted">{t.account.notifNote}</p>
            </fieldset>
          </ActionForm>
        </section>

        <div className="grid content-start gap-8">
          <section className="border border-line bg-surface p-6">
            <h2 className="mb-4 text-xl">{t.account.preferences}</h2>
            <div className="grid gap-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="font-semibold">{t.nav.language}</span>
                <LangSwitch />
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-semibold">{t.nav.theme}</span>
                <ThemeSwitch initial={theme} />
              </div>
            </div>
          </section>
          {p.role === "customer" ? (
            <section className="border border-line bg-surface-2 p-6">
              <h2 className="text-xl">{t.account.becomeFarmer}</h2>
              <p className="mt-1 text-sm text-muted">{t.account.becomeFarmerBody}</p>
              <form action={becomeFarmer} className="mt-4">
                <button type="submit" className={btn("primary", "sm")}>{t.account.becomeFarmer}</button>
              </form>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
