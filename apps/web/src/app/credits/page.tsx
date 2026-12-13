import type { Metadata } from "next";
import { Empty, PageHeader } from "@/components/ui";
import { getDict } from "@/lib/i18n";
import { PHOTO_CREDITS } from "@/lib/photo-credits";

export const metadata: Metadata = { title: "Photo credits" };

export default async function CreditsPage() {
  const { t } = await getDict();
  const cell = "px-4 py-3 text-start align-top";
  return (
    <>
      <PageHeader title={t.footer.credits} lead={t.footer.creditsLead} />
      {PHOTO_CREDITS.length === 0 ? (
        <Empty>{t.footer.creditsNone}</Empty>
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className="w-full text-sm" dir="ltr">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className={cell}>{t.footer.creditsPhoto}</th>
                <th className={cell}>{t.footer.creditsBy}</th>
                <th className={cell}>{t.footer.creditsLicence}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PHOTO_CREDITS.map((c) => (
                <tr key={c.file}>
                  <td className={cell}>
                    <a href={c.source} className="underline underline-offset-4 hover:text-terra">{c.title}</a>
                  </td>
                  <td className={cell}>{c.artist || "-"}</td>
                  <td className={cell}>{c.licence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
