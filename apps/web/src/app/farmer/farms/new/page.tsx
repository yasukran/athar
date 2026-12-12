import { saveFarm } from "@/app/actions/farms";
import { ActionForm } from "@/components/ActionForm";
import { FarmFields } from "@/components/farmer-forms";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getReference } from "@/lib/queries";

export default async function NewFarmPage() {
  const session = await requireRole("farmer", "/farmer/farms/new");
  const { t, lang } = await getDict();
  const { regions } = await getReference();
  return (
    <>
      <PageHeader title={t.farmer.newFarm} lead={t.farmer.statusHelp.draft} />
      <div className="max-w-3xl border border-line bg-surface p-6">
        <ActionForm action={saveFarm} submitLabel={t.common.save}>
          <FarmFields t={t} lang={lang} regions={regions} ownerName={session.profile.full_name} />
        </ActionForm>
      </div>
    </>
  );
}
