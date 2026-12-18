import { fill } from "@/lib/format";
import type { Dict } from "@/lib/i18n/en";
import type { Lang } from "@/lib/types";

export type FarmHours = { open_time: string; close_time: string; open_days: number[] };
export type Slot = { slot: string; remaining: number };

/** "08:00 to 18:00, every day" or "..., closed on Friday". Times are UAE time. */
export function hoursText(f: FarmHours, t: Dict, lang: Lang) {
  const day = (d: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 10, 1 + d)));
  const closed = [0, 1, 2, 3, 4, 5, 6].filter((d) => !f.open_days.includes(d));
  const days = closed.length === 0 ? t.pickup.everyDay : fill(t.pickup.closedDay, { days: closed.map(day).join(lang === "ar" ? "، " : ", ") });
  return `${f.open_time.slice(0, 5)} – ${f.close_time.slice(0, 5)}, ${days}`;
}

/** A link that opens the farm's pin in OpenStreetMap. */
export const mapLink = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=14/${lat}/${lng}`;
