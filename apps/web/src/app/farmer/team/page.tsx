import type { Metadata } from "next";
import { addTeamMember, removeTeamMember } from "@/app/actions/farms";
import { ActionForm } from "@/components/ActionForm";
import { Badge, btn, Empty, Field, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { pick } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { myFarms, type FarmTier } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Team" };

type Member = { user_id: string; full_name: string; email: string; member_role: FarmTier };

export default async function TeamPage() {
  await requireRole("farmer", "/farmer/team");
  const { t, lang } = await getDict();
  // Only farms the person owns appear here; the database refuses the team list to anyone else.
  const farms = await myFarms(["owner"]);
  const supabase = await db();
  const teams = await Promise.all(
    farms.map(async (f) => {
      const { data } = await supabase!.rpc("farm_team", { p_farm_id: f.id });
      return { farm: f, members: (data ?? []) as Member[] };
    }),
  );
  const tiers: FarmTier[] = ["owner", "worker", "driver"];

  return (
    <>
      <PageHeader title={t.farmer.team} lead={t.farmer.teamBody} />
      <dl className="mb-8 grid gap-3 md:grid-cols-3">
        {tiers.map((tier) => (
          <div key={tier} className="border border-line bg-surface p-4">
            <dt className="font-semibold">{t.farmer.tiers[tier]}</dt>
            <dd className="mt-1 text-sm text-muted">{t.farmer.tierHelp[tier]}</dd>
          </div>
        ))}
      </dl>

      {teams.length === 0 ? (
        <Empty>{t.farmer.noFarms}</Empty>
      ) : (
        <div className="grid gap-8">
          {teams.map(({ farm, members }) => (
            <section key={farm.id} className="grid gap-5 border border-line bg-surface p-6 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <h2 className="mb-3 text-xl">{pick(lang, farm.name_en, farm.name_ar)}</h2>
                <ul className="divide-y divide-line border border-line">
                  {members.map((m) => (
                    <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <span>
                        <span className="font-semibold">{m.full_name || m.email}</span>
                        <br />
                        <span className="text-sm text-muted" dir="ltr">{m.email}</span>
                      </span>
                      <span className="flex items-center gap-3">
                        <Badge tone={m.member_role === "owner" ? "green" : m.member_role === "worker" ? "neutral" : "terra"}>
                          {t.farmer.tiers[m.member_role]}
                        </Badge>
                        {m.member_role !== "owner" ? (
                          <form action={removeTeamMember}>
                            <input type="hidden" name="farm_id" value={farm.id} />
                            <input type="hidden" name="user_id" value={m.user_id} />
                            <button type="submit" className={btn("danger", "sm")}>{t.farmer.removeMember}</button>
                          </form>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <ActionForm action={addTeamMember} submitLabel={t.farmer.addMember} successMessage={t.farmer.memberAdded}>
                <input type="hidden" name="farm_id" value={farm.id} />
                <Field label={t.farmer.memberEmail} htmlFor={`email-${farm.id}`}>
                  <input id={`email-${farm.id}`} name="email" type="email" required className="field-input" dir="ltr" />
                </Field>
                <Field label={t.farmer.memberTier} htmlFor={`role-${farm.id}`}>
                  <select id={`role-${farm.id}`} name="role" className="field-input" defaultValue="worker">
                    <option value="worker">{t.farmer.tiers.worker}</option>
                    <option value="driver">{t.farmer.tiers.driver}</option>
                  </select>
                </Field>
              </ActionForm>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
