import type { Metadata } from "next";
import { reviewFarm, suspendFarm } from "@/app/actions/account";
import { ActionForm } from "@/components/ActionForm";
import { Badge, Empty, Field, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { date, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { EMIRATES, type Emirate, type FarmStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Farm reviews" };

type Queue = {
  request_id: string; farm_id: string; name_en: string | null; name_ar: string | null; owner_name: string; phone: string;
  emirate: Emirate; region_en: string | null; region_ar: string | null; farm_type: string; licence_number: string | null;
  farmer_note: string | null; document_paths: string[]; submitted_at: string;
};
type Farm = { id: string; name_en: string | null; name_ar: string | null; emirate: Emirate; status: FarmStatus; is_demo: boolean; regions: { name_en: string; name_ar: string } | null };

export default async function GovFarmsPage({ searchParams }: { searchParams: Promise<{ emirate?: string }> }) {
  await requireRole("gov_admin", "/gov/farms");
  const sp = await searchParams;
  const { t, lang } = await getDict();
  const supabase = await db();
  const emirate = EMIRATES.includes(sp.emirate as Emirate) ? (sp.emirate as Emirate) : null;

  let farmQuery = supabase!
    .from("farms")
    .select("id, name_en, name_ar, emirate, status, is_demo, regions(name_en, name_ar)")
    .is("deleted_at", null)
    .in("status", ["verified", "suspended", "rejected", "pending"])
    .order("created_at", { ascending: false })
    .limit(300);
  if (emirate) farmQuery = farmQuery.eq("emirate", emirate);

  const [canReview, canSuspend, queue, farms] = await Promise.all([
    supabase!.rpc("gov_can", { p_permission: "review_farms" }),
    supabase!.rpc("gov_can", { p_permission: "suspend" }),
    supabase!.rpc("gov_review_queue"),
    farmQuery,
  ]);
  const pending = (queue.data ?? []) as Queue[];
  const all = (farms.data ?? []) as unknown as Farm[];
  const sep = lang === "ar" ? "، " : ", ";

  return (
    <>
      <PageHeader title={t.gov.review} />
      {canReview.data !== true ? (
        <Notice tone="error">{t.gov.noPermission}</Notice>
      ) : pending.length === 0 ? (
        <Empty>{t.gov.queueEmpty}</Empty>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {pending.map((q) => (
            <article key={q.request_id} className="grid gap-3 border border-line bg-surface p-5">
              <h2 className="text-xl">{pick(lang, q.name_en, q.name_ar)}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">{t.farmer.f.ownerName}</dt><dd>{q.owner_name}</dd>
                <dt className="text-muted">{t.farmer.f.phone}</dt><dd dir="ltr" className="text-start">{q.phone}</dd>
                <dt className="text-muted">{t.market.region}</dt>
                <dd>{[pick(lang, q.region_en, q.region_ar), t.emirates[q.emirate]].filter(Boolean).join(sep)}</dd>
                <dt className="text-muted">{t.farmer.f.farmType}</dt><dd>{t.farmTypes[q.farm_type as keyof typeof t.farmTypes]}</dd>
                <dt className="text-muted">{t.farmer.licence}</dt><dd dir="ltr" className="text-start">{q.licence_number ?? "-"}</dd>
                <dt className="text-muted">{t.gov.submitted}</dt><dd>{date(lang, q.submitted_at, true)}</dd>
              </dl>
              {q.farmer_note ? <p className="border-s-2 border-line ps-3 text-sm text-muted">{q.farmer_note}</p> : null}
              <ActionForm action={reviewFarm} submitLabel={t.common.apply}>
                <input type="hidden" name="request_id" value={q.request_id} />
                <fieldset className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" name="decision" value="approve" defaultChecked /> {t.gov.approve}</label>
                  <label className="flex items-center gap-2"><input type="radio" name="decision" value="reject" /> {t.gov.rejectFarm}</label>
                </fieldset>
                <Field label={`${t.gov.reviewerNote} (${t.common.optional})`} htmlFor={`note-${q.request_id}`}>
                  <textarea id={`note-${q.request_id}`} name="note" rows={2} maxLength={1000} className="field-input" />
                </Field>
              </ActionForm>
            </article>
          ))}
        </div>
      )}

      <section className="mt-12">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl">{t.gov.farms}</h2>
          <form action="/gov/farms" className="flex items-end gap-2">
            <Field label={t.market.emirate} htmlFor="emirate">
              <select id="emirate" name="emirate" defaultValue={emirate ?? ""} className="field-input">
                <option value="">{t.market.allEmirates}</option>
                {EMIRATES.map((e) => (
                  <option key={e} value={e}>{t.emirates[e]}</option>
                ))}
              </select>
            </Field>
            <button type="submit" className="border border-primary px-3 py-2 text-sm font-semibold text-primary">{t.common.apply}</button>
          </form>
        </div>
        {all.length === 0 ? (
          <Empty>{t.gov.noData}</Empty>
        ) : (
          <ul className="divide-y divide-line border border-line bg-surface">
            {all.map((f) => (
              <li key={f.id} className="grid gap-3 px-4 py-4 lg:grid-cols-[1fr_auto] lg:items-start">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {pick(lang, f.name_en, f.name_ar)}
                    <Badge tone={f.status === "verified" ? "green" : f.status === "pending" ? "terra" : "danger"}>{t.farmStatus[f.status]}</Badge>
                    {f.is_demo ? <Badge>{t.common.demo}</Badge> : null}
                  </p>
                  <p className="text-sm text-muted">
                    {[f.regions ? pick(lang, f.regions.name_en, f.regions.name_ar) : "", t.emirates[f.emirate]].filter(Boolean).join(sep)}
                  </p>
                </div>
                {canSuspend.data === true && (f.status === "verified" || f.status === "suspended") ? (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-danger">{f.status === "verified" ? t.gov.suspend : t.gov.reinstate}</summary>
                    <div className="mt-3 w-72 max-w-full">
                      <ActionForm action={suspendFarm} submitLabel={f.status === "verified" ? t.gov.suspend : t.gov.reinstate} variant="danger">
                        <input type="hidden" name="farm_id" value={f.id} />
                        <input type="hidden" name="suspend" value={f.status === "verified" ? "1" : "0"} />
                        <Field label={t.gov.reason} htmlFor={`reason-${f.id}`}>
                          <input id={`reason-${f.id}`} name="reason" required minLength={5} maxLength={300} className="field-input" />
                        </Field>
                      </ActionForm>
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
