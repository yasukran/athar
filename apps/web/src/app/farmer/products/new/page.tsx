import { redirect } from "next/navigation";
import { saveProduct } from "@/app/actions/products";
import { ActionForm } from "@/components/ActionForm";
import { ProductFields } from "@/components/farmer-forms";
import { PriceAdvisor } from "@/components/PriceAdvisor";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getReference, myFarms } from "@/lib/queries";
import type { Unit } from "@/lib/types";

const UNITS: Unit[] = ["kg", "g", "box", "bunch", "piece", "litre", "jar"];

export default async function NewProductPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  // A draft from the assistant arrives as plain query values; the farmer still reviews and saves the form.
  const q = await searchParams;
  const prefill = {
    name_en: q.name?.slice(0, 120) ?? null,
    name_ar: q.name_ar?.slice(0, 120) ?? null,
    unit: UNITS.includes(q.unit as Unit) ? (q.unit as Unit) : undefined,
    price_aed: Number(q.price) > 0 ? Number(q.price) : undefined,
    quantity_available: Number(q.qty) > 0 ? Number(q.qty) : undefined,
    category_id: q.category,
  };
  await requireRole("farmer", "/farmer/products/new");
  const { t, lang } = await getDict();
  const [farms, { categories }] = await Promise.all([myFarms(["owner", "worker"]), getReference()]);
  if (farms.length === 0) redirect("/farmer");
  return (
    <>
      <PageHeader title={t.farmer.newProduct} />
      <div className="max-w-3xl border border-line bg-surface p-6">
        <ActionForm action={saveProduct} submitLabel={t.common.save}>
          <ProductFields t={t} lang={lang} categories={categories} farms={farms} prefill={prefill} />
          <PriceAdvisor />
        </ActionForm>
      </div>
    </>
  );
}
