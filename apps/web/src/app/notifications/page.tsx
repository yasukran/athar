import type { Metadata } from "next";
import Link from "next/link";
import { markAllNotificationsRead } from "@/app/actions/account";
import { btn, Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { date, fill, money, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import type { Dict } from "@/lib/i18n/en";
import { db } from "@/lib/supabase/server";
import type { Lang, ReservationStatus, Role } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

type Row = { id: string; type: string; payload: Record<string, unknown>; read_at: string | null; created_at: string };

/** Notifications are stored as a type and data; the text is written here in the reader's language. */
function render(n: Row, t: Dict, lang: Lang, role: Role): { text: string; href: string } {
  const s = (k: string) => (typeof n.payload[k] === "string" ? (n.payload[k] as string) : "");
  const farm = pick(lang, s("farm_name_en"), s("farm_name_ar"));
  const product = pick(lang, s("name_en"), s("name_ar"));
  const orders = role === "farmer" ? "/farmer/orders" : "/account/reservations";
  switch (n.type) {
    case "reservation_new":
      return { text: fill(t.notif.reservation_new, { reference: s("reference"), customer: s("customer_name") }), href: "/farmer/orders" };
    case "reservation_status":
      return {
        text: fill(t.notif.reservation_status, { reference: s("reference"), status: t.resStatus[s("status") as ReservationStatus] ?? s("status") }),
        href: "/account/reservations",
      };
    case "reservation_cancelled":
      return { text: fill(t.notif.reservation_cancelled, { reference: s("reference") }), href: orders };
    case "product_new":
      return { text: fill(t.notif.product_new, { farm, product }), href: `/products/${s("product_id")}` };
    case "product_unavailable":
      return { text: fill(t.notif.product_unavailable, { product }), href: `/products/${s("product_id")}` };
    case "surplus_new":
      return { text: fill(t.notif.surplus_new, { farm, product, price: money(lang, Number(n.payload.price_aed ?? 0)) }), href: `/products/${s("product_id")}` };
    case "farm_review":
      return {
        text: fill(n.payload.approved ? t.notif.farm_review_approved : t.notif.farm_review_rejected, { farm }),
        href: `/farmer/farms/${s("farm_id")}`,
      };
    case "bulk_request_new":
      return {
        text: fill(t.notif.bulk_request_new, { quantity: String(n.payload.quantity ?? ""), unit: t.units[s("unit") as keyof typeof t.units] ?? s("unit"), product: s("product_name") }),
        href: "/farmer/demand",
      };
    case "bulk_offer_new":
      return { text: fill(t.notif.bulk_offer_new, { farm, product: s("product_name") }), href: "/bulk" };
    case "bulk_offer_accepted":
      return { text: fill(t.notif.bulk_offer_accepted, { product: s("product_name") }), href: "/farmer/demand" };
    case "delivery_ready":
      return { text: fill(t.notif.delivery_ready, { reference: s("reference"), customer: s("customer_name") }), href: "/farmer/orders" };
    case "team_added": {
      const tier = s("member_role") as keyof typeof t.farmer.tiers;
      return { text: fill(t.notif.team_added, { farm, role: t.farmer.tiers[tier] ?? s("member_role") }), href: "/farmer" };
    }
    case "resource_request_new":
      return { text: fill(t.notif.resource_request_new, { resource: s("resource_name"), from: s("start_date"), to: s("end_date") }), href: "/farmer/resources?tab=requests" };
    case "resource_request_status": {
      const status = s("status") as keyof typeof t.resources.status;
      return { text: fill(t.notif.resource_request_status, { resource: s("resource_name"), status: t.resources.status[status] ?? s("status") }), href: "/farmer/resources?tab=requests" };
    }
    default:
      return { text: n.type, href: "/" };
  }
}

export default async function NotificationsPage() {
  const session = await requireUser("/notifications");
  const { t, lang } = await getDict();
  const supabase = await db();
  const { data } = await supabase!
    .from("notifications")
    .select("id, type, payload, read_at, created_at")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader
        title={t.notif.title}
        actions={
          rows.some((r) => !r.read_at) ? (
            <form action={markAllNotificationsRead}>
              <button type="submit" className={btn("outline", "sm")}>{t.notif.markAll}</button>
            </form>
          ) : null
        }
      />
      {rows.length === 0 ? (
        <Empty>{t.notif.empty}</Empty>
      ) : (
        <ul className="divide-y divide-line border border-line bg-surface">
          {rows.map((n) => {
            const { text, href } = render(n, t, lang, session.profile.role);
            return (
              <li key={n.id} className={`flex flex-wrap items-baseline justify-between gap-3 px-4 py-3 ${n.read_at ? "" : "border-s-4 border-s-terra"}`}>
                <Link href={href} className={`hover:text-terra ${n.read_at ? "" : "font-semibold"}`}>{text}</Link>
                <time className="text-xs text-muted" dateTime={n.created_at}>{date(lang, n.created_at, true)}</time>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
