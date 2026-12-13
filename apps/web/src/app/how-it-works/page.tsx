import type { Metadata } from "next";
import Link from "next/link";
import { Badge, btn, PageHeader } from "@/components/ui";
import { getDict } from "@/lib/i18n";
import type { ReservationStatus } from "@/lib/types";

export const metadata: Metadata = { title: "How it works" };

const ORDER: ReservationStatus[] = ["pending", "accepted", "preparing", "ready", "completed", "rejected", "cancelled"];

export default async function HowItWorksPage() {
  const { t } = await getDict();
  const roles: [string, string[]][] = [
    [t.how.customersTitle, t.how.customers],
    [t.how.farmersTitle, t.how.farmers],
    [t.how.govTitle, t.how.gov],
  ];
  const cell = "px-4 py-3 text-start align-top";
  return (
    <>
      <PageHeader title={t.how.title} lead={t.how.lead} />

      <div className="grid gap-5 lg:grid-cols-3">
        {roles.map(([title, items]) => (
          <section key={title} className="border border-line border-t-4 border-t-primary bg-surface p-6">
            <h2 className="text-xl">{title}</h2>
            <ol className="mt-3 grid list-decimal gap-2 ps-5 text-muted marker:font-semibold marker:text-terra">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <section className="mt-12">
        <h2 className="text-2xl">{t.how.notifTitle}</h2>
        <p className="mt-2 max-w-prose text-muted">{t.how.notifLead}</p>
        <div className="mt-4 overflow-x-auto border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className={cell}>{t.how.notifWho}</th>
                <th className={cell}>{t.how.notifWhen}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {t.how.notif.map(([who, when]) => (
                <tr key={who + when}>
                  <td className={`${cell} font-semibold`}>{who}</td>
                  <td className={cell}>{when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl">{t.how.stepsTitle}</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {ORDER.map((status) => (
            <div key={status} className="border border-line bg-surface p-4">
              <dt>
                <Badge tone={status === "rejected" || status === "cancelled" ? "danger" : status === "pending" || status === "preparing" ? "terra" : "green"}>
                  {t.resStatus[status]}
                </Badge>
              </dt>
              <dd className="mt-2 text-muted">{t.how.steps[status]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-12 grid gap-5 md:grid-cols-2">
        <section className="border border-line bg-surface p-6">
          <h2 className="text-xl">{t.how.payTitle}</h2>
          <p className="mt-2 text-muted">{t.how.payBody}</p>
        </section>
        <section className="border border-line bg-surface p-6">
          <h2 className="text-xl">{t.how.demoTitle}</h2>
          <p className="mt-2 text-muted">{t.how.demoBody}</p>
        </section>
      </div>

      <p className="mt-10 flex flex-wrap gap-3">
        <Link href="/marketplace" className={btn("primary")}>{t.home.ctaBrowse}</Link>
        <Link href="/auth/register" className={btn("outline")}>{t.nav.register}</Link>
      </p>
    </>
  );
}
