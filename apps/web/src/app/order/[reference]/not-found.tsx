import Link from "next/link";
import { btn, Notice } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export default async function OrderNotFound() {
  const { t } = await getDict();
  return (
    <div className="mx-auto grid max-w-md gap-4">
      <Notice tone="error">{t.checkout.notFound}</Notice>
      <Link href="/order" className={`${btn("outline")} w-fit`}>{t.checkout.track}</Link>
    </div>
  );
}
