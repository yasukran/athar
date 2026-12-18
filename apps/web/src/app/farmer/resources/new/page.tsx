import { redirect } from "next/navigation";
import { saveResource } from "@/app/actions/resources";
import { ActionForm } from "@/components/ActionForm";
import { ResourceFields } from "@/components/ResourceFields";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { Emirate } from "@/lib/types";

export default async function NewResourcePage() {
  await requireRole("farmer", "/farmer/resources/new");
  const { t, lang } = await getDict();
  const farms = await myFarms(["owner", "worker"]);
  if (farms.length === 0) redirect("/farmer/resources");
  const supabase = (await db())!;
  const { data } = await supabase.from("farms").select("emirate").eq("id", farms[0].id).maybeSingle();
  return (
    <>
      <PageHeader title={t.resources.add} />
      <div className="max-w-3xl rounded-[16px] border border-line bg-surface p-6">
        <ActionForm action={saveResource} submitLabel={t.common.save}>
          <ResourceFields t={t} lang={lang} farms={farms} defaultEmirate={(data?.emirate as Emirate | undefined) ?? null} />
        </ActionForm>
      </div>
    </>
  );
}
