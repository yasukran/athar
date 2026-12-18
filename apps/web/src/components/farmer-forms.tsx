import { Field } from "@/components/ui";
import { pick } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import { QuickAdd } from "@/components/QuickAdd";
import { EMIRATES, FARM_TYPES, UNITS, type Category, type FarmRow, type Lang, type Region, type Unit } from "@/lib/types";

/** Fields for creating or editing a farm. Rendered inside an ActionForm. */
export function FarmFields({ t, lang, regions, farm, ownerName }: { t: Dict; lang: Lang; regions: Region[]; farm?: FarmRow; ownerName: string }) {
  const f = t.farmer.f;
  return (
    <>
      {farm ? <input type="hidden" name="id" value={farm.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={f.nameEn} htmlFor="name_en">
          <input id="name_en" name="name_en" maxLength={120} defaultValue={farm?.name_en ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={f.nameAr} htmlFor="name_ar">
          <input id="name_ar" name="name_ar" maxLength={120} defaultValue={farm?.name_ar ?? ""} className="field-input" dir="rtl" />
        </Field>
        <Field label={f.ownerName} htmlFor="owner_name">
          <input id="owner_name" name="owner_name" required minLength={2} maxLength={120} defaultValue={farm?.owner_name ?? ownerName} className="field-input" />
        </Field>
        <Field label={f.phone} htmlFor="phone" hint={t.product.phoneHint}>
          <input id="phone" name="phone" type="tel" required defaultValue={farm?.phone ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={f.emirate} htmlFor="emirate">
          <select id="emirate" name="emirate" defaultValue={farm?.emirate ?? "AUH"} className="field-input">
            {EMIRATES.map((e) => (
              <option key={e} value={e}>{t.emirates[e]}</option>
            ))}
          </select>
        </Field>
        <Field label={f.region} htmlFor="region_id">
          <select id="region_id" name="region_id" defaultValue={farm?.region_id ?? ""} className="field-input">
            <option value="">{t.market.allRegions}</option>
            {EMIRATES.map((e) => (
              <optgroup key={e} label={t.emirates[e]}>
                {regions.filter((r) => r.emirate === e).map((r) => (
                  <option key={r.id} value={r.id}>{pick(lang, r.name_en, r.name_ar)}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label={f.farmType} htmlFor="farm_type">
          <select id="farm_type" name="farm_type" defaultValue={farm?.farm_type ?? "date_palm"} className="field-input">
            {FARM_TYPES.map((ft) => (
              <option key={ft} value={ft}>{t.farmTypes[ft]}</option>
            ))}
          </select>
        </Field>
        <Field label={`${f.size} (${t.common.optional})`} htmlFor="size_hectares">
          <input id="size_hectares" name="size_hectares" type="number" min="0.01" step="0.01" defaultValue={farm?.size_hectares ?? ""} className="field-input" />
        </Field>
      </div>
      <Field label={`${f.address} (${t.common.optional})`} htmlFor="address">
        <input id="address" name="address" maxLength={300} defaultValue={farm?.address ?? ""} className="field-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`${f.latitude} (${t.common.optional})`} htmlFor="latitude" hint={f.coordsHint}>
          <input id="latitude" name="latitude" type="number" step="0.000001" min="22.4" max="26.5" defaultValue={farm?.latitude ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={`${f.longitude} (${t.common.optional})`} htmlFor="longitude">
          <input id="longitude" name="longitude" type="number" step="0.000001" min="51" max="56.7" defaultValue={farm?.longitude ?? ""} className="field-input" dir="ltr" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`${f.descEn} (${t.common.optional})`} htmlFor="description_en">
          <textarea id="description_en" name="description_en" rows={4} maxLength={2000} defaultValue={farm?.description_en ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={`${f.descAr} (${t.common.optional})`} htmlFor="description_ar">
          <textarea id="description_ar" name="description_ar" rows={4} maxLength={2000} defaultValue={farm?.description_ar ?? ""} className="field-input" dir="rtl" />
        </Field>
        <Field label={f.crops} htmlFor="crops">
          <input id="crops" name="crops" defaultValue={farm?.crops.join(", ") ?? ""} className="field-input" />
        </Field>
        <Field label={f.practices} htmlFor="practices">
          <input id="practices" name="practices" defaultValue={farm?.practices.join(", ") ?? ""} className="field-input" />
        </Field>
      </div>
      <div className="grid gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="offers_pickup" defaultChecked={farm?.offers_pickup ?? true} /> {f.offersPickup}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="offers_delivery" defaultChecked={farm?.offers_delivery ?? false} /> {f.offersDelivery}
        </label>
      </div>
      <fieldset className="grid gap-3 rounded-[12px] border border-line p-4">
        <legend className="px-1 text-sm font-semibold">{t.pickup.hours}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.pickup.opens} htmlFor="open_time">
            <input id="open_time" name="open_time" type="time" step="3600" required defaultValue={(farm?.open_time ?? "08:00").slice(0, 5)} className="field-input" dir="ltr" />
          </Field>
          <Field label={t.pickup.closes} htmlFor="close_time">
            <input id="close_time" name="close_time" type="time" step="3600" required defaultValue={(farm?.close_time ?? "18:00").slice(0, 5)} className="field-input" dir="ltr" />
          </Field>
          <Field label={t.pickup.capacity} htmlFor="pickup_slot_capacity">
            <input id="pickup_slot_capacity" name="pickup_slot_capacity" type="number" min="1" max="100" required defaultValue={farm?.pickup_slot_capacity ?? 4} className="field-input" dir="ltr" />
          </Field>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="font-semibold">{t.pickup.days}:</span>
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <label key={d} className="flex items-center gap-1.5">
              <input type="checkbox" name="open_days" value={d} defaultChecked={(farm?.open_days ?? [0, 1, 2, 3, 4, 5, 6]).includes(d)} />
              {new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 10, 1 + d)))}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

export type ProductEdit = {
  id: string;
  farm_id: string;
  category_id: string;
  name_en: string | null;
  name_ar: string | null;
  description_en: string | null;
  description_ar: string | null;
  unit: Unit;
  price_aed: number;
  quantity_available: number;
  is_seasonal: boolean;
  season_start_month: number | null;
  season_end_month: number | null;
  available_from: string | null;
  available_until: string | null;
};

/** Fields for creating or editing a product listing. */
export function ProductFields({
  t,
  lang,
  categories,
  farms,
  product,
  prefill,
}: {
  t: Dict;
  lang: Lang;
  categories: Category[];
  farms: { id: string; name_en: string | null; name_ar: string | null }[];
  product?: ProductEdit;
  /** Starting values for a new listing, for example a draft read from the assistant. */
  prefill?: Partial<ProductEdit>;
}) {
  const p = t.farmer.p;
  const d: Partial<ProductEdit> | undefined = product ?? prefill;
  const months = (id: string, label: string, value: number | null | undefined) => (
    <Field label={label} htmlFor={id}>
      <select id={id} name={id} defaultValue={value ?? ""} className="field-input">
        <option value="">-</option>
        {t.months.map((m, i) => (
          <option key={m} value={i + 1}>{m}</option>
        ))}
      </select>
    </Field>
  );
  return (
    <>
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={p.farm} htmlFor="farm_id">
          <select id="farm_id" name="farm_id" defaultValue={d?.farm_id ?? farms[0]?.id} className="field-input">
            {farms.map((f) => (
              <option key={f.id} value={f.id}>{pick(lang, f.name_en, f.name_ar)}</option>
            ))}
          </select>
        </Field>
        <Field label={p.category} htmlFor="category_id">
          <select id="category_id" name="category_id" defaultValue={d?.category_id ?? categories[0]?.id} className="field-input">
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{pick(lang, c.name_en, c.name_ar)}</option>
            ))}
          </select>
        </Field>
        <Field label={p.nameEn} htmlFor="name_en">
          <input id="name_en" name="name_en" maxLength={120} defaultValue={d?.name_en ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={p.nameAr} htmlFor="name_ar">
          <input id="name_ar" name="name_ar" maxLength={120} defaultValue={d?.name_ar ?? ""} className="field-input" dir="rtl" />
        </Field>
        <Field label={p.unit} htmlFor="unit">
          <select id="unit" name="unit" defaultValue={d?.unit ?? "kg"} className="field-input">
            {UNITS.map((u) => (
              <option key={u} value={u}>{t.units[u]}</option>
            ))}
          </select>
        </Field>
        <Field label={p.price} htmlFor="price_aed">
          <input id="price_aed" name="price_aed" type="number" required min="0.01" step="0.01" defaultValue={d?.price_aed ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={p.quantity} htmlFor="quantity_available">
          <input id="quantity_available" name="quantity_available" type="number" required min="0" step="0.01" defaultValue={d?.quantity_available ?? ""} className="field-input" dir="ltr" />
          <QuickAdd target="quantity_available" steps={[5, 10, 25, 50]} label={t.pickup.quickAdd} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`${p.descEn} (${t.common.optional})`} htmlFor="description_en">
          <textarea id="description_en" name="description_en" rows={3} maxLength={2000} defaultValue={d?.description_en ?? ""} className="field-input" dir="ltr" />
        </Field>
        <Field label={`${p.descAr} (${t.common.optional})`} htmlFor="description_ar">
          <textarea id="description_ar" name="description_ar" rows={3} maxLength={2000} defaultValue={d?.description_ar ?? ""} className="field-input" dir="rtl" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_seasonal" defaultChecked={d?.is_seasonal ?? false} /> {p.seasonal}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {months("season_start_month", p.seasonStart, d?.season_start_month)}
        {months("season_end_month", p.seasonEnd, d?.season_end_month)}
        <Field label={`${p.availableFrom} (${t.common.optional})`} htmlFor="available_from">
          <input id="available_from" name="available_from" type="date" defaultValue={d?.available_from ?? ""} className="field-input" />
        </Field>
        <Field label={`${p.availableUntil} (${t.common.optional})`} htmlFor="available_until">
          <input id="available_until" name="available_until" type="date" defaultValue={d?.available_until ?? ""} className="field-input" />
        </Field>
      </div>
    </>
  );
}
