import type { Metadata } from "next";
import Link from "next/link";
import { setProductStatus } from "@/app/actions/products";
import { Badge, btn, Empty, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { money, num, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { ProductStatus, Unit } from "@/lib/types";

export const metadata: Metadata = { title: "Products" };

type Row = { id: string; farm_id: string; name_en: string | null; name_ar: string | null; unit: Unit; price_aed: number; quantity_available: number; status: ProductStatus };

export default async function FarmerProductsPage() {
  await requireRole("farmer", "/farmer/products");
  const { t, lang } = await getDict();
  const farms = await myFarms(["owner", "worker"]);
  const supabase = await db();
  const ids = farms.map((f) => f.id);
  const { data } = ids.length
    ? await supabase!
        .from("products")
        .select("id, farm_id, name_en, name_ar, unit, price_aed, quantity_available, status")
        .in("farm_id", ids)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(500)
    : { data: [] };
  const rows = (data ?? []) as Row[];
  const farmName = new Map(farms.map((f) => [f.id, pick(lang, f.name_en, f.name_ar)]));
  const anyUnverified = farms.some((f) => f.status !== "verified");

  const action = (id: string, status: ProductStatus, label: string, variant: "outline" | "danger" = "outline") => (
    <form action={setProductStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={btn(variant, "sm")}>{label}</button>
    </form>
  );

  return (
    <>
      <PageHeader
        title={t.farmer.products}
        actions={farms.length > 0 ? <Link href="/farmer/products/new" className={btn("primary", "sm")}>{t.farmer.newProduct}</Link> : null}
      />
      {anyUnverified && farms.length > 0 ? (
        <div className="mb-6">
          <Notice>{t.farmer.needVerified}</Notice>
        </div>
      ) : null}
      {farms.length === 0 ? (
        <Empty>
          {t.farmer.noFarms}{" "}
          <Link href="/farmer/farms/new" className="font-semibold text-ink underline underline-offset-4">{t.farmer.newFarm}</Link>
        </Empty>
      ) : rows.length === 0 ? (
        <Empty>{t.farmer.noProducts}</Empty>
      ) : (
        <ul className="divide-y divide-line border border-line bg-surface">
          {rows.map((p) => (
            <li key={p.id} className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/farmer/products/${p.id}`} className="text-lg font-semibold hover:text-terra">{pick(lang, p.name_en, p.name_ar)}</Link>
                  <Badge tone={p.status === "active" ? "green" : p.status === "sold_out" ? "danger" : "neutral"}>{t.productStatus[p.status]}</Badge>
                </p>
                <p className="text-sm text-muted tabular-nums">
                  {farmName.get(p.farm_id)} · {money(lang, p.price_aed)} {t.common.aed} {t.common.per} {t.units[p.unit]} · {num(lang, p.quantity_available)} {t.units[p.unit]}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/farmer/products/${p.id}`} className={btn("outline", "sm")}>{t.farmer.editProduct}</Link>
                {p.status === "active" ? action(p.id, "paused", t.farmer.pause) : null}
                {p.status === "paused" ? action(p.id, "active", t.farmer.resume) : null}
                {p.status === "active" ? action(p.id, "sold_out", t.farmer.markSoldOut) : null}
                {action(p.id, "archived", t.farmer.archive, "danger")}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
