import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-3xl">{t.auth.registerTitle}</h1>
      <div className="border border-line bg-surface p-6">
        <ActionForm action={signUp} submitLabel={t.auth.submitRegister} successMessage={t.auth.checkEmail}>
          <Field label={t.auth.fullName} htmlFor="full_name">
            <input id="full_name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" className="field-input" />
          </Field>
          <Field label={t.auth.email} htmlFor="email">
            <input id="email" name="email" type="email" required autoComplete="email" className="field-input" dir="ltr" />
          </Field>
          <Field label={t.auth.password} htmlFor="password" hint={t.auth.passwordHint}>
            <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field-input" dir="ltr" />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold">{t.auth.accountType}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="role" value="customer" defaultChecked /> {t.auth.customer}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="role" value="farmer" /> {t.auth.farmer}
            </label>
          </fieldset>
        </ActionForm>
      </div>
      <p className="mt-4 text-sm text-muted">
        {t.auth.haveAccount}{" "}
        <Link href="/auth/login" className="font-semibold text-ink underline underline-offset-4">{t.nav.login}</Link>
      </p>
      <p className="mt-6 text-xs text-muted">{t.auth.govNote}</p>
    </div>
  );
}
