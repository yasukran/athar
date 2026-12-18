import { Field } from "@/components/ui";
import { pick } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import { PRICE_UNITS, RESOURCE_CATEGORIES, RESOURCE_TYPES, type Resource } from "@/lib/resources";
import { EMIRATES, type Emirate, type Lang } from "@/lib/types";

/** Fields for creating or editing a resource listing. */
export function ResourceFields({ t, lang, farms, resource, defaultEmirate }: { t: Dict; lang: Lang; farms: { id: string; name_en: string | null; name_ar: string | null }[]; resource?: Resource; defaultEmirate?: Emirate | null }) {
  const r = t.resources;
  return (
    <>
      {resource ? (
        <input type="hidden" name="id" value={resource.id} />
      ) : (
        <Field label={r.farm} htmlFor="farm_id">
          <select id="farm_id" name="farm_id" className="field-input" defaultValue={farms[0]?.id}>
            {farms.map((f) => <option key={f.id} value={f.id}>{pick(lang, f.name_en, f.name_ar)}</option>)}
          </select>
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={r.name} htmlFor="name">
          <input id="name" name="name" required minLength={2} maxLength={120} defaultValue={resource?.name ?? ""} className="field-input" />
        </Field>
        <Field label={r.nameAr} htmlFor="name_ar">
          <input id="name_ar" name="name_ar" maxLength={120} defaultValue={resource?.name_ar ?? ""} className="field-input" dir="rtl" />
        </Field>
      </div>
      <Field label={r.description} htmlFor="description">
        <textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={resource?.description ?? ""} className="field-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={r.category} htmlFor="category">
          <select id="category" name="category" defaultValue={resource?.category ?? "machinery"} className="field-input">
            {RESOURCE_CATEGORIES.map((c) => <option key={c} value={c}>{r.categories[c]}</option>)}
          </select>
        </Field>
        <Field label={r.type} htmlFor="transaction_type">
          <select id="transaction_type" name="transaction_type" defaultValue={resource?.transaction_type ?? "rent"} className="field-input">
            {RESOURCE_TYPES.map((c) => <option key={c} value={c}>{r.types[c]}</option>)}
          </select>
        </Field>
        <Field label={r.price} htmlFor="price_aed">
          <input id="price_aed" name="price_aed" type="number" min="0" step="0.01" defaultValue={resource?.price_aed ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={r.priceUnit} htmlFor="price_unit">
          <select id="price_unit" name="price_unit" defaultValue={resource?.price_unit ?? "day"} className="field-input">
            {PRICE_UNITS.map((c) => <option key={c} value={c}>{r.per[c]}</option>)}
          </select>
        </Field>
        <Field label={r.emirate} htmlFor="emirate">
          <select id="emirate" name="emirate" defaultValue={resource?.emirate ?? defaultEmirate ?? "AUH"} className="field-input">
            {EMIRATES.map((e) => <option key={e} value={e}>{t.emirates[e]}</option>)}
          </select>
        </Field>
        <Field label={r.location} htmlFor="location_note">
          <input id="location_note" name="location_note" maxLength={200} defaultValue={resource?.location_note ?? ""} className="field-input" />
        </Field>
        <Field label={r.from} htmlFor="available_from">
          <input id="available_from" name="available_from" type="date" defaultValue={resource?.available_from ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={r.to} htmlFor="available_to">
          <input id="available_to" name="available_to" type="date" defaultValue={resource?.available_to ?? ""} className="field-input" dir="ltr" />
        </Field>
      </div>
      <p className="text-xs text-muted">{r.noPayment}</p>
    </>
  );
}
