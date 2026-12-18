import Image from "next/image";
import { notFound } from "next/navigation";
import { saveProduct } from "@/app/actions/products";
import { ActionForm } from "@/components/ActionForm";
import { ImageUploader } from "@/components/client";
import { ProductFields, type ProductEdit } from "@/components/farmer-forms";
import { PriceAdvisor } from "@/components/PriceAdvisor";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { storageUrl } from "@/lib/env";
import { pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference, myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole("farmer", `/farmer/products/${id}`);
  const { t, lang } = await getDict();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await db();
  const [farms, { categories }, { data }, images] = await Promise.all([
    myFarms(["owner", "worker"]),
    getReference(),
    supabase!.from("products").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase!.from("product_images").select("id, path").eq("product_id", id).order("created_at"),
  ]);
  const product = data as ProductEdit | null;
  // Only products of the farmer's own farms can be edited here.
  if (!product || !farms.some((f) => f.id === product.farm_id)) notFound();

  return (
    <>
      <PageHeader title={pick(lang, product.name_en, product.name_ar)} />
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <section className="border border-line bg-surface p-6">
          <h2 className="mb-4 text-xl">{t.farmer.editProduct}</h2>
          <ActionForm action={saveProduct} submitLabel={t.common.save}>
            <ProductFields t={t} lang={lang} categories={categories} farms={farms} product={product} />
            <PriceAdvisor />
          </ActionForm>
        </section>
        <section className="h-fit border border-line bg-surface p-6">
          <h2 className="mb-3 text-xl">{t.farmer.f.photos}</h2>
          {(images.data ?? []).length > 0 ? (
            <ul className="mb-4 grid grid-cols-3 gap-2">
              {(images.data ?? []).map((img) => (
                <li key={img.id} className="relative aspect-square overflow-hidden border border-line">
                  <Image src={storageUrl("product-images", img.path)!} alt="" fill sizes="120px" className="object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
          <ImageUploader farmId={product.farm_id} productId={product.id} />
        </section>
      </div>
    </>
  );
}
