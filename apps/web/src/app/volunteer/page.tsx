import type { Metadata } from "next";
import Link from "next/link";
import { saveVolunteer, withdrawVolunteer } from "@/app/actions/community";
import { ActionForm } from "@/components/ActionForm";
import { btn, Field, Notice, PageHeader } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { EMIRATES, type Emirate } from "@/lib/types";

export const metadata: Metadata = { title: "Volunteer" };

type Volunteer = { full_name: string; phone: string; emirate: Emirate; availability: string; note: string | null };

export default async function VolunteerPage() {
  const { t } = await getDict();
  const session = await getSession();
  const supabase = await db();
  let mine: Volunteer | null = null;
  if (session && supabase) {
    const { data } = await supabase.from("volunteers").select("full_name, phone, emirate, availability, note").eq("user_id", session.userId).maybeSingle();
    mine = data as Volunteer | null;
  }

  return (
    <>
      <PageHeader title={t.volunteer.title} lead={t.volunteer.lead} />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <section className="grid content-start gap-4">
          <h2 className="text-xl">{t.volunteer.what}</h2>
          <ul className="grid gap-2">
            {t.volunteer.whatItems.map((item) => (
              <li key={item} className="border-s-4 border-s-primary bg-surface px-4 py-3">{item}</li>
            ))}
          </ul>
          <p className="text-sm text-muted">{t.volunteer.safety}</p>
        </section>

        <section className="h-fit border border-line bg-surface p-6">
          <h2 className="mb-4 text-xl">{t.volunteer.formTitle}</h2>
          {!session ? (
            <div className="grid gap-4">
              <Notice>{t.volunteer.loginFirst}</Notice>
              <p className="flex flex-wrap gap-3">
                <Link href="/auth/login?next=/volunteer" className={btn("primary")}>{t.nav.login}</Link>
                <Link href="/auth/register" className={btn("outline")}>{t.nav.register}</Link>
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {mine ? <Notice tone="success">{t.volunteer.signedUp}</Notice> : null}
              <ActionForm action={saveVolunteer} submitLabel={mine ? t.volunteer.update : t.volunteer.submit} successMessage={t.volunteer.saved}>
                <Field label={t.auth.fullName} htmlFor="full_name">
                  <input id="full_name" name="full_name" required minLength={2} maxLength={120} defaultValue={mine?.full_name ?? session.profile.full_name} className="field-input" />
                </Field>
                <Field label={t.product.phone} htmlFor="phone" hint={t.product.phoneHint}>
                  <input id="phone" name="phone" type="tel" required defaultValue={mine?.phone ?? session.profile.phone ?? ""} className="field-input" dir="ltr" />
                </Field>
                <Field label={t.market.emirate} htmlFor="emirate">
                  <select id="emirate" name="emirate" defaultValue={mine?.emirate ?? "AUH"} className="field-input">
                    {EMIRATES.map((e) => (
                      <option key={e} value={e}>{t.emirates[e]}</option>
                    ))}
                  </select>
                </Field>
                <Field label={t.volunteer.availability} htmlFor="availability" hint={t.volunteer.availabilityHint}>
                  <input id="availability" name="availability" required minLength={2} maxLength={200} defaultValue={mine?.availability ?? ""} className="field-input" />
                </Field>
                <Field label={`${t.product.note} (${t.common.optional})`} htmlFor="note">
                  <textarea id="note" name="note" rows={2} maxLength={500} defaultValue={mine?.note ?? ""} className="field-input" />
                </Field>
                <p className="text-xs text-muted">{t.volunteer.consent}</p>
              </ActionForm>
              {mine ? (
                <form action={withdrawVolunteer}>
                  <button type="submit" className={btn("danger", "sm")}>{t.volunteer.withdraw}</button>
                </form>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
