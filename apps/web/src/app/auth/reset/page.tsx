import { requestPasswordReset } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export default async function ResetPage() {
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-2 text-3xl">{t.auth.resetTitle}</h1>
      <p className="mb-6 text-muted">{t.auth.resetBody}</p>
      <div className="border border-line bg-surface p-6">
        <ActionForm action={requestPasswordReset} submitLabel={t.auth.resetSubmit} successMessage={t.auth.resetSent}>
          <Field label={t.auth.email} htmlFor="email">
            <input id="email" name="email" type="email" required autoComplete="email" className="field-input" dir="ltr" />
          </Field>
        </ActionForm>
      </div>
    </div>
  );
}
