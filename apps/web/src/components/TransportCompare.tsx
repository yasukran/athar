"use client";
import { useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import { fill, money, num } from "@/lib/format";
import type { Emirate, Unit } from "@/lib/types";

type Row = { emirate: Emirate; market: string; median: number; min: number; max: number; n: number; newest: string };

/** Price by emirate, with the farmer's own transport cost taken off the other emirates. */
export function TransportCompare({ rows, home, unit }: { rows: Row[]; home: Emirate | null; unit: Unit }) {
  const { t, lang } = useI18n();
  const [cost, setCost] = useState("0.40");
  const c = Math.max(0, Number(cost) || 0);
  const top = Math.max(...rows.map((r) => r.max), 1);
  const net = (r: Row) => (r.emirate === home ? r.median : r.median - c);
  const best = [...rows].sort((a, b) => net(b) - net(a))[0];
  return (
    <div className="grid gap-4">
      <label className="grid max-w-xs gap-1 text-sm font-semibold">
        {fill(t.mi.transport, { unit: t.units[unit] })}
        <input type="number" min="0" step="0.05" value={cost} onChange={(e) => setCost(e.target.value)} className="field-input" dir="ltr" />
      </label>
      <ul className="grid gap-3">
        {rows.map((r) => (
          <li key={r.emirate} className="grid gap-1 sm:grid-cols-[11rem_1fr_9rem] sm:items-center sm:gap-3">
            <span className="text-sm font-semibold">
              {t.emirates[r.emirate]} {r.emirate === home ? <span className="font-normal text-muted">({t.mi.home})</span> : null}
            </span>
            <span className="relative h-5" dir="ltr" title={`${t.mi.low} ${money(lang, r.min)}, ${t.mi.high} ${money(lang, r.max)}`}>
              <span className="absolute inset-y-2 rounded-full bg-surface-2" style={{ left: `${(r.min / top) * 100}%`, width: `${((r.max - r.min) / top) * 100}%` }} />
              <span className={`absolute top-0.5 h-4 w-4 -translate-x-1/2 rounded-full ${r.emirate === best.emirate ? "bg-primary" : "bg-olive"}`} style={{ left: `${(r.median / top) * 100}%` }} />
            </span>
            <span className="text-sm tabular-nums">
              <span className="font-bold">{money(lang, r.median)}</span>{" "}
              {r.emirate !== home && c > 0 ? <span className={net(r) === net(best) ? "font-semibold text-primary" : "text-muted"}>({t.mi.net}: {money(lang, net(r))})</span> : null}
              <span className="block text-xs text-muted">{fill(t.mi.observations, { n: num(lang, r.n, 0) })}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
