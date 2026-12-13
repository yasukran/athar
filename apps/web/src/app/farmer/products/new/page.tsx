import { redirect } from "next/navigation";
import { saveProduct } from "@/app/actions/products";
import { ActionForm } from "@/components/ActionForm";
import { ProductFields } from "@/components/farmer-forms";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getReference, myFarms } from "@/lib/queries";

export default async function NewProductPage() {
  await requireRole("farmer", "/farmer/products/new");
  const { t, lang } = await getDict();
  const [farms, { categories }] = await Promise.all([myFarms(["owner", "worker"]), getReference()]);
  if (farms.length === 0) redirect("/farmer");
  return (
    <>
      <PageHeader title={t.farmer.newProduct} />
      <div className="max-w-3xl border border-line bg-surface p-6">
        <ActionForm action={saveProduct} submitLabel={t.common.save}>
          <ProductFields t={t} lang={lang} categories={categories} farms={farms} />
        </ActionForm>
      </div>
    </>
  );
}
