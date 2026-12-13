import Image from "next/image";
import { notFound } from "next/navigation";
import { addCertification, saveFarm, submitVerification } from "@/app/actions/farms";
import { ActionForm } from "@/components/ActionForm";
import { ImageUploader } from "@/components/client";
import { FarmFields } from "@/components/farmer-forms";
import { Badge, Field, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { storageUrl } from "@/lib/env";
import { pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { getReference } from "@/lib/queries";
import { db } from "@/lib/supabase/server";
import type { FarmRow } from "@/lib/types";

export default async function EditFarmPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireRole("farmer", `/farmer/farms/${id}`);
  const { t, lang } = await getDict();
  const supabase = await db();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  // RLS returns the row only if the farm is public or the user is a member;
  // only the owner may open this edit page (the database refuses other tiers too).
  const [{ data: member }, { data: farmData }, { regions }] = await Promise.all([
    supabase!.from("farm_members").select("farm_id").eq("farm_id", id).eq("user_id", session.userId).eq("member_role", "owner").maybeSingle(),
    supabase!.from("farms").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    getReference(),
  ]);
  const farm = farmData as FarmRow | null;
  if (!member || !farm) notFound();

  const [images, certs, lastRequest] = await Promise.all([
    supabase!.from("farm_images").select("id, path").eq("farm_id", id).order("created_at"),
    supabase!.from("farm_certifications").select("id, name, issuer, status").eq("farm_id", id),
    supabase!.from("farm_verification_requests").select("status, reviewer_note").eq("farm_id", id).order("created_at", { ascending: false }).limit(1),
  ]);
  const review = lastRequest.data?.[0];
  const canSubmit = farm.status === "draft" || farm.status === "rejected";

  return (
    <>
      <PageHeader title={pick(lang, farm.name_en, farm.name_ar)} lead={t.farmer.statusHelp[farm.status]} />
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <section className="border border-line bg-surface p-6">
          <h2 className="mb-4 text-xl">{t.farmer.editFarm}</h2>
          <ActionForm action={saveFarm} submitLabel={t.common.save}>
            <FarmFields t={t} lang={lang} regions={regions} farm={farm} ownerName={session.profile.full_name} />
          </ActionForm>
        </section>

        <div className="grid content-start gap-8">
          <section className="border border-line bg-surface p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-xl">{t.farmer.verification}</h2>
              <Badge tone={farm.status === "verified" ? "green" : "terra"}>{t.farmStatus[farm.status]}</Badge>
            </div>
            {review?.reviewer_note ? <Notice>{review.reviewer_note}</Notice> : null}
            {canSubmit ? (
              <div className="mt-3">
                <ActionForm action={submitVerification} submitLabel={t.farmer.submitVerification}>
                  <input type="hidden" name="farm_id" value={farm.id} />
                  <Field label={`${t.farmer.licence} (${t.common.optional})`} htmlFor="licence_number">
                    <input id="licence_number" name="licence_number" maxLength={60} className="field-input" dir="ltr" />
                  </Field>
                  <Field label={`${t.farmer.verificationNote} (${t.common.optional})`} htmlFor="note">
                    <textarea id="note" name="note" rows={2} maxLength={1000} className="field-input" />
                  </Field>
                </ActionForm>
              </div>
            ) : (
              <p className="text-sm text-muted">{t.farmer.statusHelp[farm.status]}</p>
            )}
          </section>

          <section className="border border-line bg-surface p-6">
            <h2 className="mb-3 text-xl">{t.farmer.f.photos}</h2>
            {(images.data ?? []).length > 0 ? (
              <ul className="mb-4 grid grid-cols-3 gap-2">
                {(images.data ?? []).map((img) => (
                  <li key={img.id} className="relative aspect-square overflow-hidden border border-line">
                    <Image src={storageUrl("farm-images", img.path)!} alt="" fill sizes="120px" className="object-cover" />
                  </li>
                ))}
              </ul>
            ) : null}
            <ImageUploader farmId={farm.id} />
          </section>

          <section className="border border-line bg-surface p-6">
            <h2 className="mb-3 text-xl">{t.farm.certifications}</h2>
            <ul className="mb-4 grid gap-2 text-sm">
              {(certs.data ?? []).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{c.name}{c.issuer ? ` · ${c.issuer}` : ""}</span>
                  <Badge tone={c.status === "verified" ? "green" : "neutral"}>{c.status === "verified" ? t.farm.certVerified : t.farm.certUnverified}</Badge>
                </li>
              ))}
            </ul>
            <ActionForm action={addCertification} submitLabel={t.farmer.addCert} variant="outline">
              <input type="hidden" name="farm_id" value={farm.id} />
              <Field label={t.farmer.certName} htmlFor="cert_name">
                <input id="cert_name" name="name" required minLength={2} maxLength={160} className="field-input" />
              </Field>
              <Field label={`${t.farmer.certIssuer} (${t.common.optional})`} htmlFor="cert_issuer">
                <input id="cert_issuer" name="issuer" maxLength={160} className="field-input" />
              </Field>
            </ActionForm>
          </section>
        </div>
      </div>
    </>
  );
}
