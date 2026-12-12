import { updatePassword } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export default async function UpdatePasswordPage() {
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-3xl">{t.auth.updatePassword}</h1>
      <div className="border border-line bg-surface p-6">
        <ActionForm action={updatePassword} submitLabel={t.auth.updatePassword} successMessage={t.auth.passwordUpdated}>
          <Field label={t.auth.newPassword} htmlFor="password" hint={t.auth.passwordHint}>
            <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field-input" dir="ltr" />
          </Field>
        </ActionForm>
      </div>
    </div>
  );
}
