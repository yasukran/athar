import Link from "next/link";
import { notFound } from "next/navigation";
import { reportResource, requestResource, saveResource } from "@/app/actions/resources";
import { ActionForm } from "@/components/ActionForm";
import { ResourceTile, resourcePrice } from "@/components/ResourceBits";
import { ResourceFields } from "@/components/ResourceFields";
import { ResourceImageUploader } from "@/components/ResourceImageUploader";
import { Badge, Field, Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fill, isoDay, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { RESOURCE_SELECT, type Resource } from "@/lib/resources";
import { db } from "@/lib/supabase/server";

export default async function ResourcePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  await requireRole("farmer", `/farmer/resources/${id}`);
  const { t, lang } = await getDict();
  const r = t.resources;
  const supabase = (await db())!;
  const { data } = await supabase.from("resources").select(RESOURCE_SELECT).eq("id", id).maybeSingle();
  if (!data) notFound();
  const x = data as unknown as Resource;
  const farms = await myFarms();
  const mine = farms.some((f) => f.id === x.farm_id && (f.tier === "owner" || f.tier === "worker"));
  const staff = farms.some((f) => f.tier === "owner" || f.tier === "worker");
  // Dates already taken by accepted bookings. Only the listing's farm and the requester can read request rows,
  // so other visitors rely on the database refusing a clash when they send a request.
  const { data: booked } = await supabase.from("resource_requests").select("start_date, end_date").eq("resource_id", id).eq("status", "accepted").order("start_date");
  const today = isoDay(0);
  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
      <div className="grid content-start gap-5">
        {(await searchParams).new === "1" ? <Notice tone="success">{t.common.saved}</Notice> : null}
        <ResourceTile r={x} className="aspect-[16/9] w-full rounded-[20px]" />
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="green">{r.types[x.transaction_type]}</Badge>
          <Badge tone="neutral">{r.categories[x.category]}</Badge>
          {x.status !== "active" ? <Badge tone="terra">{r.statuses[x.status]}</Badge> : null}
          {x.is_demo ? <Badge tone="neutral">{t.common.demo}</Badge> : null}
        </div>
        <h1 className="text-4xl">{pick(lang, x.name, x.name_ar)}</h1>
        <p className="font-display text-3xl font-bold tabular-nums">{resourcePrice(x, t, lang)}</p>
        {x.description ? <p className="max-w-prose whitespace-pre-line text-muted">{x.description}</p> : null}
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="inline font-semibold">{r.by}: </dt>
            <dd className="inline">
              <Link href={`/farms/${x.farm_id}`} className="underline underline-offset-4">{pick(lang, x.farms?.name_en ?? null, x.farms?.name_ar ?? null)}</Link>
              {x.farms?.status === "verified" ? <span className="ms-2 font-semibold text-primary">✓ {r.verified}</span> : null}
            </dd>
          </div>
          <div>
            <dt className="inline font-semibold">{r.emirate}: </dt>
            <dd className="inline">{[x.location_note, t.emirates[x.emirate]].filter(Boolean).join(lang === "ar" ? "، " : ", ")}</dd>
          </div>
          {x.available_from || x.available_to ? (
            <div>
              <dt className="inline font-semibold">{r.from}: </dt>
              <dd className="inline tabular-nums">{fill(r.dates, { from: x.available_from ?? "…", to: x.available_to ?? "…" })}</dd>
            </div>
          ) : null}
          {(booked ?? []).length > 0 ? (
            <div>
              <dt className="inline font-semibold">{r.booked}: </dt>
              <dd className="inline tabular-nums">{(booked ?? []).map((b) => fill(r.dates, { from: b.start_date, to: b.end_date })).join("; ")}</dd>
            </div>
          ) : null}
        </dl>
        <p className="text-xs text-muted">{r.noPayment}</p>
      </div>

      <div className="grid content-start gap-5">
        {mine ? (
          <>
            <Notice>{r.own}</Notice>
            <ResourceImageUploader farmId={x.farm_id} resourceId={x.id} />
            <div className="rounded-[16px] border border-line bg-surface p-5">
              <h2 className="mb-4 text-xl">{r.edit}</h2>
              <ActionForm action={saveResource} submitLabel={t.common.save}>
                <ResourceFields t={t} lang={lang} farms={farms} resource={x} />
              </ActionForm>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-[16px] border border-line bg-surface p-5">
              <h2 className="mb-4 text-xl">{r.request}</h2>
              {!staff ? (
                <Notice>{r.farmersOnly}</Notice>
              ) : x.status !== "active" ? (
                <Notice>{t.errors.resource_unavailable}</Notice>
              ) : (
                <ActionForm action={requestResource} submitLabel={r.send} successMessage={r.sent}>
                  <input type="hidden" name="resource_id" value={x.id} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={r.start} htmlFor="start_date">
                      <input id="start_date" name="start_date" type="date" required min={x.available_from && x.available_from > today ? x.available_from : today} max={x.available_to ?? undefined} className="field-input" dir="ltr" />
                    </Field>
                    <Field label={r.end} htmlFor="end_date">
                      <input id="end_date" name="end_date" type="date" required min={today} max={x.available_to ?? undefined} className="field-input" dir="ltr" />
                    </Field>
                  </div>
                  <Field label={r.message} htmlFor="message">
                    <textarea id="message" name="message" rows={3} maxLength={1000} className="field-input" />
                  </Field>
                </ActionForm>
              )}
            </div>
            <details className="rounded-[16px] border border-line p-5">
              <summary className="cursor-pointer text-sm font-semibold text-muted">{r.report}</summary>
              <div className="mt-4">
                <ActionForm action={reportResource} submitLabel={r.reportSend} successMessage={r.reported} variant="outline">
                  <input type="hidden" name="resource_id" value={x.id} />
                  <Field label={r.reportReason} htmlFor="reason">
                    <textarea id="reason" name="reason" rows={2} required minLength={5} maxLength={1000} className="field-input" />
                  </Field>
                </ActionForm>
              </div>
            </details>
          </>
        )}
      </div>
    </div>
  );
}
