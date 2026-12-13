import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-3xl">{t.auth.loginTitle}</h1>
      <div className="border border-line bg-surface p-6">
        <ActionForm action={signIn} submitLabel={t.auth.submitLogin}>
          <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
          <Field label={t.auth.email} htmlFor="email">
            <input id="email" name="email" type="email" required autoComplete="email" className="field-input" dir="ltr" />
          </Field>
          <Field label={t.auth.password} htmlFor="password">
            <input id="password" name="password" type="password" required autoComplete="current-password" className="field-input" dir="ltr" />
          </Field>
        </ActionForm>
      </div>
      <p className="mt-4 text-sm">
        <Link href="/auth/reset" className="underline underline-offset-4">{t.auth.forgot}</Link>
      </p>
      <p className="mt-2 text-sm text-muted">
        {t.auth.noAccount}{" "}
        <Link href="/auth/register" className="font-semibold text-ink underline underline-offset-4">{t.nav.register}</Link>
      </p>
      <div className="mt-8 border-t border-line pt-6">
        <button type="button" disabled aria-disabled="true" className="flex w-full cursor-not-allowed items-center justify-between border border-line bg-surface-2 px-4 py-3 font-semibold text-muted">
          <span>{t.auth.uaePassButton}</span>
          <span className="rounded-[3px] bg-surface px-2 py-0.5 text-xs">{t.auth.uaePassSoon}</span>
        </button>
        <p className="mt-2 text-xs text-muted">{t.auth.uaePassNote}</p>
      </div>
    </div>
  );
}
