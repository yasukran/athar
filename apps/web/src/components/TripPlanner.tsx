"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FarmMapLazy } from "@/components/client";
import { useI18n } from "@/components/I18nProvider";
import { Badge, btn } from "@/components/ui";
import { fill, num } from "@/lib/format";
import type { Emirate } from "@/lib/types";

export type Destination = {
  id: string;
  name: string;
  place: string;
  emirate: Emirate;
  pilot: boolean;
  type: string;
  typeLabel: string;
  lat: number;
  lng: number;
  demo: boolean;
  pickup: boolean;
  delivery: boolean;
  open: string;
  close: string;
  days: number[];
  hours: string;
  products: string[];
  categories: string[];
};
export type MyPickup = { farmId: string; at: string; reference: string };

const KEY = "athar_trip";
const ROAD = 1.3;
const SPEED = 70;
/** Straight-line distance in km between two points. */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
const drive = (a: Destination, b: Destination) => {
  const d = km(a, b) * ROAD;
  return { km: d, min: (d / SPEED) * 60 };
};
/** A Google Maps directions link through every stop, in order. Opens Google Maps; no key or account needed. */
function gmaps(stops: { lat: number; lng: number }[]) {
  const pt = (s: { lat: number; lng: number }) => `${s.lat},${s.lng}`;
  if (stops.length === 1) return `https://www.google.com/maps/search/?api=1&query=${pt(stops[0])}`;
  const mid = stops.slice(1, -1).map(pt).join("|");
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${pt(stops[0])}&destination=${pt(stops[stops.length - 1])}${mid ? `&waypoints=${encodeURIComponent(mid)}` : ""}`;
}
/** Visits the nearest unvisited stop each time, starting from the first one. */
function shorten(stops: Destination[]) {
  if (stops.length < 3) return stops;
  const out = [stops[0]];
  const rest = stops.slice(1);
  while (rest.length > 0) {
    const last = out[out.length - 1];
    rest.sort((x, y) => km(last, x) - km(last, y));
    out.push(rest.shift()!);
  }
  return out;
}

export function TripPlanner({ destinations, pickups, categories, initialStops, initialDate, today }: { destinations: Destination[]; pickups: MyPickup[]; categories: { id: string; name: string }[]; initialStops: string[]; initialDate: string; today: string }) {
  const { t, lang } = useI18n();
  const v = t.visit;
  const byId = useMemo(() => new Map(destinations.map((d) => [d.id, d])), [destinations]);
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState("09:00");
  const [stay, setStay] = useState(45);
  const [ids, setIds] = useState<string[]>(initialStops.filter((id) => byId.has(id)));
  const [area, setArea] = useState<"pilot" | "all">(destinations.some((d) => d.pilot) ? "pilot" : "all");
  const [type, setType] = useState("");
  const [openOnly, setOpenOnly] = useState(true);
  const [focus, setFocus] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [hours, setHours] = useState(4);
  const [likes, setLikes] = useState<string[]>([]);
  const [near, setNear] = useState("");

  // Brings back a trip saved earlier on this device.
  function openSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { ids: string[]; date: string } | null;
      if (!saved || !Array.isArray(saved.ids) || saved.ids.length === 0) return setNote(v.noSaved);
      setIds(saved.ids.filter((id) => byId.has(id)));
      if (saved.date >= today) setDate(saved.date);
      setNote("");
    } catch {
      setNote(v.noSaved);
    }
  }

  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const isOpen = (d: Destination) => d.days.includes(weekday);
  const dayPickups = pickups.filter((p) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date(p.at)) === date);
  // Booked pickups for the chosen date are always part of the trip.
  const allIds = [...new Set([...ids, ...dayPickups.map((p) => p.farmId).filter((id) => byId.has(id))])];
  const stops = allIds.map((id) => byId.get(id)!).filter(Boolean);

  const shown = destinations.filter((d) => (area === "all" || d.pilot) && (!type || d.type === type) && (!openOnly || isOpen(d)));
  const types = [...new Map(destinations.map((d) => [d.type, d.typeLabel])).entries()];
  const locale = lang === "ar" ? "ar-AE" : "en-AE";
  const clock = (mins: number) => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 1, 0, Math.round(mins))));
  const pickupMinutes = (iso: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Dubai" }).format(new Date(iso)).split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  };

  // Walk the itinerary: arrival time at each stop, and the drive from the one before.
  let at = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5));
  let totalKm = 0;
  const plan = stops.map((s, i) => {
    const leg = i > 0 ? drive(stops[i - 1], s) : null;
    if (leg) {
      at += leg.min;
      totalKm += leg.km;
    }
    const arrive = at;
    at += stay;
    const pickup = dayPickups.find((p) => p.farmId === s.id) ?? null;
    return { s, leg, arrive, pickup, late: pickup ? arrive > pickupMinutes(pickup.at) + 59 : false };
  });
  const startMin = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5));

  const toggle = (id: string) => setIds((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const move = (i: number, by: number) =>
    setIds(() => {
      const c = [...allIds];
      const j = i + by;
      if (j < 0 || j >= c.length) return c;
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const link = () => `${location.origin}/visit?stops=${allIds.join(",")}&date=${date}`;

  function suggest() {
    const pool = destinations.filter((d) => isOpen(d) && (area === "all" || d.pilot) && (likes.length === 0 || d.categories.some((c) => likes.includes(c))));
    if (pool.length === 0) return setNote(v.suggestNone);
    const origin = byId.get(near) ?? pool[0];
    const picked: Destination[] = [];
    let budget = hours * 60;
    let here = origin;
    const rest = [...pool];
    while (rest.length > 0) {
      rest.sort((x, y) => km(here, x) - km(here, y));
      const next = rest.shift()!;
      const cost = (picked.length === 0 ? 0 : drive(here, next).min) + stay;
      if (cost > budget) break;
      budget -= cost;
      picked.push(next);
      here = next;
    }
    if (picked.length === 0) return setNote(v.suggestNone);
    setIds(picked.map((d) => d.id));
    setNote(fill(v.suggested, { n: num(lang, picked.length, 0), h: num(lang, hours, 0) }));
  }

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-primary text-primary-ink" : "bg-surface-2 hover:bg-olive-soft"}`;
  return (
    <div className="grid gap-8">
      <div className="grid gap-3 rounded-[16px] bg-surface p-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <label className="grid gap-1 text-sm font-semibold">{v.date}<input type="date" value={date} min={today} onChange={(e) => e.target.value && setDate(e.target.value)} className="field-input" dir="ltr" /></label>
        <label className="grid gap-1 text-sm font-semibold">{v.startTime}<input type="time" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className="field-input" dir="ltr" /></label>
        <label className="grid gap-1 text-sm font-semibold">{v.perStop}<input type="number" min={15} max={180} step={15} value={stay} onChange={(e) => setStay(Math.max(15, Math.min(180, Number(e.target.value) || 45)))} className="field-input" dir="ltr" /></label>
        <label className="grid gap-1 text-sm font-semibold">{v.area}
          <select value={area} onChange={(e) => setArea(e.target.value as "pilot" | "all")} className="field-input">
            <option value="pilot">{v.areaPilot}</option>
            <option value="all">{v.areaAll}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">{v.type}
          <select value={type} onChange={(e) => setType(e.target.value)} className="field-input">
            <option value="">{v.anyType}</option>
            {types.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm font-semibold"><input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />{v.openOnly}</label>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section>
          <h2 className="mb-3 text-2xl">{v.destinations}</h2>
          {shown.length === 0 ? <p className="text-muted">{v.none}</p> : null}
          <ul className="grid max-h-[34rem] gap-3 overflow-y-auto pe-1">
            {shown.map((d) => {
              const inTrip = allIds.includes(d.id);
              return (
                <li key={d.id} className={`grid gap-2 rounded-[14px] border p-4 ${focus === d.id ? "border-primary" : "border-line"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <button type="button" onClick={() => setFocus(d.id)} className="text-start font-bold hover:text-primary">{d.name}</button>
                    <span className="flex flex-wrap gap-1.5">
                      {d.type === "attraction" ? <Badge tone="terra">{d.typeLabel}</Badge> : <Badge tone={d.demo ? "neutral" : "green"}>{d.demo ? t.common.demo : t.resources.verified}</Badge>}
                      {d.pickup ? <Badge>{t.pickup.badgePickup}</Badge> : null}
                      {d.delivery ? <Badge tone="terra">{t.pickup.badgeDelivery}</Badge> : null}
                    </span>
                  </div>
                  <p className="text-sm text-muted">{d.typeLabel} · {d.place}</p>
                  <p className="text-sm tabular-nums">{t.pickup.hours}: {d.hours}{!isOpen(d) ? <span className="ms-2 font-semibold text-terra">{v.closed}</span> : null}</p>
                  {d.products.length > 0 ? <p className="text-sm"><span className="text-muted">{v.sells}:</span> {d.products.join(lang === "ar" ? "، " : ", ")}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => toggle(d.id)} className={btn(inTrip ? "outline" : "primary", "sm")}>{inTrip ? v.added : v.add}</button>
                    {d.type === "attraction" ? <a href={`https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lng}`} target="_blank" rel="noreferrer" className={btn("outline", "sm")}>Google Maps</a> : <Link href={`/farms/${d.id}`} className={btn("outline", "sm")}>{v.reserve}</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <div className="grid content-start gap-4">
          <FarmMapLazy
            farms={shown.map((d) => ({ id: d.id, name: d.name, place: d.place, lat: d.lat, lng: d.lng, listings: d.hours }))}
            openLabel={t.farm.open}
            focusId={focus}
            onPick={setFocus}
            className="relative z-0 h-[22rem] w-full rounded-[16px] border border-line"
          />
          <section className="rounded-[16px] border border-line p-5">
            <h2 className="text-2xl">{v.itinerary}</h2>
            {dayPickups.length > 0 ? <p className="mt-1 text-sm text-primary">{v.pickupsAdded}</p> : null}
            {plan.length === 0 ? (
              <>
                <p className="mt-3 text-muted">{v.empty}</p>
                <button type="button" onClick={openSaved} className={`${btn("outline", "sm")} mt-3`}>{v.openSaved}</button>
              </>
            ) : (
              <>
                <ol className="mt-4 grid gap-0">
                  {plan.map((x, i) => (
                    <li key={x.s.id} className="relative grid gap-1 border-s-2 border-primary pb-5 ps-5 last:pb-0">
                      <span className="absolute -start-[0.8rem] top-0 grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-ink">{num(lang, i + 1, 0)}</span>
                      {x.leg ? <p className="text-xs text-muted">{fill(v.leg, { km: num(lang, x.leg.km, 0), min: num(lang, x.leg.min, 0) })}</p> : null}
                      <p className="font-bold">{x.s.name}</p>
                      <p className="text-sm tabular-nums">{fill(v.arrive, { time: clock(x.arrive) })} · {x.s.hours}</p>
                      {!isOpen(x.s) ? <p className="text-sm font-semibold text-terra">{v.closed}</p> : null}
                      {x.pickup ? <p className="text-sm font-semibold text-primary">{fill(v.pickup, { time: clock(pickupMinutes(x.pickup.at)), ref: x.pickup.reference })}</p> : null}
                      {x.late ? <p className="text-sm font-semibold text-terra">{v.pickupLate}</p> : null}
                      <p className="flex flex-wrap gap-3 text-xs font-semibold">
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="underline underline-offset-2 disabled:opacity-40">{v.up}</button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === plan.length - 1} className="underline underline-offset-2 disabled:opacity-40">{v.down}</button>
                        {x.pickup ? null : <button type="button" onClick={() => toggle(x.s.id)} className="text-terra underline underline-offset-2">{v.remove}</button>}
                        {x.s.type === "attraction" ? null : <Link href={`/farms/${x.s.id}`} className="underline underline-offset-2">{v.reserve}</Link>}
                      </p>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 font-semibold">{fill(v.total, { stops: num(lang, plan.length, 0), km: num(lang, totalKm, 0), hours: num(lang, (at - startMin) / 60, 1) })}</p>
                <p className="mt-1 text-xs text-muted">{v.estimate}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={gmaps(plan.map((x) => x.s))} target="_blank" rel="noreferrer" className={btn("primary", "sm")}>{lang === "ar" ? "افتح المسار في خرائط Google" : "Open route in Google Maps"}</a>
                  <button type="button" onClick={() => setIds(shorten(stops).map((s) => s.id))} className={btn("outline", "sm")}>{v.optimise}</button>
                  <button type="button" onClick={() => { try { localStorage.setItem(KEY, JSON.stringify({ ids: allIds, date })); setNote(v.saved); } catch { /* storage unavailable */ } }} className={btn("primary", "sm")}>{v.save}</button>
                  <button type="button" onClick={() => { void navigator.clipboard?.writeText(link()); setNote(v.copied); }} className={btn("outline", "sm")}>{v.copy}</button>
                  <button type="button" onClick={() => { setIds([]); setNote(""); }} className={btn("outline", "sm")}>{v.clear}</button>
                </div>
              </>
            )}
            {note ? <p className="mt-3 text-sm font-semibold text-primary" role="status">{note}</p> : null}
          </section>
        </div>
      </div>

      <section className="rounded-[20px] bg-olive-soft p-5 sm:p-6">
        <h2 className="text-2xl">{v.suggestTitle}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted">{v.suggestLead}</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-[auto_auto_1fr_auto] lg:items-end">
          <label className="grid gap-1 text-sm font-semibold">{v.hoursAvailable}
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="field-input">
              {[2, 3, 4, 6, 8].map((h) => <option key={h} value={h}>{fill(v.hoursN, { n: num(lang, h, 0) })}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">{v.startFrom}
            <select value={near} onChange={(e) => setNear(e.target.value)} className="field-input">
              <option value="">—</option>
              {destinations.filter((d) => area === "all" || d.pilot).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <div className="grid gap-1 text-sm font-semibold">{v.interests}
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button key={c.id} type="button" aria-pressed={likes.includes(c.id)} onClick={() => setLikes((l) => (l.includes(c.id) ? l.filter((x) => x !== c.id) : [...l, c.id]))} className={chip(likes.includes(c.id))}>{c.name}</button>
              ))}
            </div>
          </div>
          <button type="button" onClick={suggest} className={btn("primary")}>{v.suggest}</button>
        </div>
      </section>
    </div>
  );
}
