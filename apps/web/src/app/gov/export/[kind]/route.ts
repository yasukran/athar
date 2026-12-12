import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase/server";

const SOURCES: Record<string, string> = {
  supply: "gov_supply_by_region",
  surplus: "gov_surplus_by_month",
  farms: "gov_farms_by_emirate",
};

function toCsv(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    // Neutralise spreadsheet formula injection.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))].join("\n");
}

// Aggregated CSV exports. The database checks the export permission
// (gov_log_export) and the government role (the analytics functions), and
// records the export in the audit log.
export async function GET(_: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const source = SOURCES[kind];
  const supabase = await db();
  if (!source || !supabase) return new NextResponse("Not found", { status: 404 });

  const logged = await supabase.rpc("gov_log_export", { p_kind: kind });
  if (logged.error) return new NextResponse("Forbidden", { status: 403 });
  const { data, error } = await supabase.rpc(source);
  if (error) return new NextResponse("Forbidden", { status: 403 });

  // The BOM lets Excel read Arabic region names correctly.
  return new NextResponse("﻿" + toCsv((data ?? []) as Record<string, unknown>[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="athar-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
