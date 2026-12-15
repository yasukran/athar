import type { Lang } from "@/lib/types";

/** Replaces {name} placeholders in a translated string. */
export function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

/** Content in the reader's language when available, otherwise the other language. */
export function pick(lang: Lang, en: string | null | undefined, ar: string | null | undefined) {
  return (lang === "ar" ? ar || en : en || ar) ?? "";
}

const locale = (lang: Lang) => (lang === "ar" ? "ar-AE" : "en-AE");

export function num(lang: Lang, value: number | string | null | undefined, digits = 2) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(locale(lang), { maximumFractionDigits: digits }).format(n);
}

export function money(lang: Lang, value: number | string | null | undefined) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(locale(lang), { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
}

export function date(lang: Lang, value: string | Date | null | undefined, withTime = false) {
  if (!value) return "";
  return new Intl.DateTimeFormat(locale(lang), {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: "Asia/Dubai",
  }).format(new Date(value));
}

/** Normalises UAE numbers (050…, 9715…, 009715…, +9715…) to +971XXXXXXXXX, or null when invalid. */
export function normalisePhone(input: string): string | null {
  let s = input.replace(/[\s\-().]/g, "");
  if (s.startsWith("00971")) s = "+" + s.slice(2);
  else if (s.startsWith("971")) s = "+" + s;
  else if (s.startsWith("0")) s = "+971" + s.slice(1);
  return /^\+971[0-9]{8,9}$/.test(s) ? s : null;
}

/** True when the given time is still ahead of the server clock. */
export function isFuture(value: string) {
  return new Date(value).getTime() > Date.now();
}

/** "Sweet peppers" -> "sweet-peppers". Used to look up an optional photo by product or farm name. */
export function slug(value: string | null | undefined) {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Today's date plus a number of days, as YYYY-MM-DD. */
export function isoDay(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

/** Whole days from now until a timestamp, never less than zero. */
export function daysUntil(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
}

/** The current time in milliseconds. Kept here so server components stay free of direct clock calls. */
export function nowMs() {
  return Date.now();
}
