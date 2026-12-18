import type { Metadata } from "next";
import Link from "next/link";
import { respondResourceRequest, setResourceStatus } from "@/app/actions/resources";
import { ActionForm } from "@/components/ActionForm";
import { ResourceCard, resourcePrice } from "@/components/ResourceBits";
import { Badge, btn, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fill, pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms } from "@/lib/queries";
import { RESOURCE_CATEGORIES, RESOURCE_SELECT, RESOURCE_TYPES, type RequestStatus, type Resource } from "@/lib/resources";
import { db } from "@/lib/supabase/server";
import { EMIRATES } from "@/lib/types";

export const metadata: Metadata = { title: "Resource Exchange" };

type Req = {
  id: string;
  resource_id: string;
  requester_id: string;
  start_date: string;
  end_date: string;
  message: string;
  owner_note: string | null;
  status: RequestStatus;
  resources: { name: string; name_ar: string | null; farm_id: string } | null;
};
const tone = (s: RequestStatus) => (s === "accepted" || s === "completed" ? "green" : s === "pending" ? "terra" : "neutral");

export default async function ResourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("farmer", "/farmer/resources");
  const { t, lang } = await getDict();
  const r = t.resources;
  const q = await searchParams;
  const tab = q.tab === "mine" || q.tab === "requests" ? q.tab : "browse";
  const supabase = (await db())!;
  const farms = await myFarms(["owner", "worker"]);
  const farmIds = farms.map((f) => f.id);

  const tabs = [
    ["browse", r.browse],
    ["mine", r.mine],
    ["requests", r.requests],
  ] as const;
  const header = (
    <>
      <PageHeader title={r.title} lead={r.lead} actions={farms.length > 0 ? <Link href="/farmer/resources/new" className={btn("primary")}>{r.add}</Link> : undefined} />
      <nav className="mb-6 flex gap-1.5" aria-label={r.title}>
        {tabs.map(([id, label]) => (
          <Link key={id} href={`/farmer/resources?tab=${id}`} aria-current={tab === id ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === id ? "bg-primary text-primary-ink" : "bg-surface-2 hover:bg-olive-soft"}`}>
            {label}
          </Link>
        ))}
      </nav>
    </>
  );

  if (tab === "browse") {
    let query = supabase.from("resources").select(RESOURCE_SELECT).eq("status", "active");
    if (RESOURCE_CATEGORIES.includes(q.category as never)) query = query.eq("category", q.category!);
    if (RESOURCE_TYPES.includes(q.type as never)) query = query.eq("transaction_type", q.type!);
    if (EMIRATES.includes(q.emirate as never)) query = query.eq("emirate", q.emirate!);
    const max = Number(q.max);
    // "Up to X" keeps free and by-agreement listings in the results.
    if (max > 0) query = query.or(`price_aed.lte.${max},price_aed.is.null`);
    if (q.on && /^\d{4}-\d{2}-\d{2}$/.test(q.on)) {
      query = query.or(`available_from.is.null,available_from.lte.${q.on}`).or(`available_to.is.null,available_to.gte.${q.on}`);
    }
    const sort = q.sort === "price_asc" || q.sort === "price_desc" ? q.sort : "newest";
    query = sort === "newest" ? query.order("created_at", { ascending: false }) : query.order("price_aed", { ascending: sort === "price_asc", nullsFirst: sort === "price_asc" });
    const { data } = await query.limit(120);
    const items = (data ?? []) as unknown as Resource[];
    const select = (name: string, any: string, options: readonly string[], labels: Record<string, string>) => (
      <select name={name} defaultValue={q[name] ?? ""} className="field-input" aria-label={any}>
        <option value="">{any}</option>
        {options.map((o) => <option key={o} value={o}>{labels[o]}</option>)}
      </select>
    );
    return (
      <>
        {header}
        <form className="mb-6 grid gap-3 rounded-[16px] bg-surface p-4 sm:grid-cols-3 lg:grid-cols-7">
          <input type="hidden" name="tab" value="browse" />
          {select("category", r.anyCategory, RESOURCE_CATEGORIES, r.categories)}
          {select("type", r.anyType, RESOURCE_TYPES, r.types)}
          {select("emirate", r.anyEmirate, EMIRATES, t.emirates)}
          <input name="max" type="number" min="0" step="1" defaultValue={q.max ?? ""} placeholder={r.maxPrice} aria-label={r.maxPrice} className="field-input" dir="ltr" />
          <input name="on" type="date" defaultValue={q.on ?? ""} aria-label={r.availableOn} title={r.availableOn} className="field-input" dir="ltr" />
          {select("sort", r.sort, ["newest", "price_asc", "price_desc"], r.sorts)}
          <button type="submit" className={btn("primary")}>{r.apply}</button>
        </form>
        {items.length === 0 ? (
          <Empty>{r.empty}</Empty>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((x) => <ResourceCard key={x.id} r={x} t={t} lang={lang} />)}
          </div>
        )}
        <p className="mt-6 text-xs text-muted">{r.noPayment}</p>
      </>
    );
  }

  if (tab === "mine") {
    const { data } = farmIds.length > 0 ? await supabase.from("resources").select(RESOURCE_SELECT).in("farm_id", farmIds).order("created_at", { ascending: false }) : { data: [] };
    const items = (data ?? []) as unknown as Resource[];
    return (
      <>
        {header}
        {items.length === 0 ? (
          <Empty>{r.emptyMine}</Empty>
        ) : (
          <ul className="grid gap-3">
            {items.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line p-4">
                <div>
                  <Link href={`/farmer/resources/${x.id}`} className="font-bold hover:text-primary">{pick(lang, x.name, x.name_ar)}</Link>{" "}
                  <Badge tone={x.status === "active" ? "green" : "neutral"}>{r.statuses[x.status]}</Badge>
                  <p className="text-sm text-muted">{r.types[x.transaction_type]} · {resourcePrice(x, t, lang)} · {pick(lang, x.farms?.name_en ?? null, x.farms?.name_ar ?? null)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/farmer/resources/${x.id}`} className={btn("outline", "sm")}>{r.edit}</Link>
                  {(x.status === "active" ? (["paused", "archived"] as const) : x.status === "paused" ? (["active", "archived"] as const) : (["active"] as const)).map((s) => (
                    <form key={s} action={setResourceStatus}>
                      <input type="hidden" name="id" value={x.id} />
                      <input type="hidden" name="status" value={s} />
                      <button type="submit" className={btn("outline", "sm")}>{s === "active" ? r.resume : s === "paused" ? r.pause : r.archive}</button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  // Requests: the row rules return the ones I sent and the ones for my farms' listings.
  const { data } = await supabase
    .from("resource_requests")
    .select("id, resource_id, requester_id, start_date, end_date, message, owner_note, status, resources(name, name_ar, farm_id)")
    .order("created_at", { ascending: false })
    .limit(200);
  const all = (data ?? []) as unknown as Req[];
  const incoming = all.filter((x) => x.resources && farmIds.includes(x.resources.farm_id));
  const outgoing = all.filter((x) => x.requester_id === session.userId);
  const row = (x: Req, mine: boolean) => (
    <li key={x.id} className="grid gap-3 rounded-[14px] border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/farmer/resources/${x.resource_id}`} className="font-bold hover:text-primary">{pick(lang, x.resources?.name ?? null, x.resources?.name_ar ?? null)}</Link>
        <Badge tone={tone(x.status)}>{r.status[x.status]}</Badge>
      </div>
      <p className="text-sm tabular-nums">{fill(r.dates, { from: x.start_date, to: x.end_date })}</p>
      {x.message ? <p className="text-sm text-muted">“{x.message}”</p> : null}
      {x.owner_note ? <p className="text-sm">{x.owner_note}</p> : null}
      <div className="flex flex-wrap gap-2">
        {(mine ? (x.status === "pending" || x.status === "accepted" ? (["cancelled"] as const) : []) : x.status === "pending" ? (["accepted", "rejected"] as const) : x.status === "accepted" ? (["completed"] as const) : []).map((s) => (
          <ActionForm key={s} action={respondResourceRequest} submitLabel={s === "accepted" ? r.accept : s === "rejected" ? r.reject : s === "completed" ? r.complete : r.cancel} variant={s === "accepted" || s === "completed" ? "primary" : "outline"} className="grid gap-2">
            <input type="hidden" name="request_id" value={x.id} />
            <input type="hidden" name="status" value={s} />
          </ActionForm>
        ))}
      </div>
    </li>
  );
  return (
    <>
      {header}
      <section>
        <h2 className="mb-3 text-2xl">{r.incoming}</h2>
        {incoming.length === 0 ? <Empty>{r.noRequests}</Empty> : <ul className="grid gap-3 md:grid-cols-2">{incoming.map((x) => row(x, false))}</ul>}
      </section>
      <section className="mt-10">
        <h2 className="mb-3 text-2xl">{r.outgoing}</h2>
        {outgoing.length === 0 ? <Empty>{r.noRequests}</Empty> : <ul className="grid gap-3 md:grid-cols-2">{outgoing.map((x) => row(x, true))}</ul>}
      </section>
    </>
  );
}
