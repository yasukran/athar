import type { ReactNode } from "react";

/** Button look, usable on <button> and <Link>. */
export function btn(variant: "primary" | "outline" | "quiet" | "danger" = "primary", size: "md" | "sm" = "md") {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition-[background-color,opacity,transform] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed";
  const sizes = size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2.5 text-[0.95rem]";
  const looks = {
    primary: "bg-primary text-primary-ink hover:opacity-90",
    outline: "border border-primary text-primary hover:bg-olive-soft",
    quiet: "text-ink underline decoration-line underline-offset-4 hover:decoration-terra",
    danger: "border border-danger text-danger hover:bg-danger-soft",
  }[variant];
  return `${base} ${sizes} ${looks}`;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "green" | "terra" | "danger"; children: ReactNode }) {
  const tones = {
    neutral: "bg-surface-2 text-ink",
    green: "bg-olive-soft text-olive",
    terra: "bg-terra-soft text-terra",
    danger: "bg-danger-soft text-danger",
  }[tone];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones}`}>{children}</span>;
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  htmlFor: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="border border-dashed border-line px-5 py-10 text-center text-muted">{children}</div>;
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        {lead ? <p className="mt-2 text-muted">{lead}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "terra" | "green" }) {
  const colour = tone === "terra" ? "text-terra" : tone === "green" ? "text-primary" : "";
  return (
    <div className="rounded-[16px] bg-surface p-5">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-1 font-display text-4xl font-bold tabular-nums ${colour}`}>{value}</div>
    </div>
  );
}

/** One horizontal bar of a simple bar chart. Colours come from tokens, so it reads in both themes. */
export function BarRow({ label, value, max, display, tone = "green" }: { label: string; value: number; max: number; display: string; tone?: "green" | "terra" }) {
  const width = max > 0 ? Math.max(value > 0 ? 2 : 0, (value / max) * 100) : 0;
  return (
    <div className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate">{label}</span>
      <span className="h-3 overflow-hidden rounded-full bg-surface-2">
        <span className={`block h-full rounded-full ${tone === "terra" ? "bg-terra" : "bg-primary"}`} style={{ width: `${width}%` }} />
      </span>
      <span className="tabular-nums text-muted">{display}</span>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  const tones = {
    info: "border-s-olive bg-olive-soft",
    error: "border-s-danger bg-danger-soft",
    success: "border-s-primary bg-olive-soft",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`border-s-4 px-4 py-3 text-sm ${tones}`}>
      {children}
    </div>
  );
}

export function NotConfigured({ title, body }: { title: string; body: string }) {
  return (
    <div className="border border-line bg-surface p-6">
      <h2 className="text-xl">{title}</h2>
      <p className="mt-2 max-w-prose text-muted">{body}</p>
    </div>
  );
}

/** Shown where a product or farm has no photograph. A drawn palm frond, not a stock photo. */
export function Frond({ className = "" }: { className?: string }) {
  return (
    <div className={`grid place-items-center bg-surface-2 text-olive ${className}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" className="h-1/2 w-1/2 opacity-60" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M32 60V30" />
        <path d="M32 30C30 18 22 10 10 8c4 10 11 18 22 22z" />
        <path d="M32 30c2-12 10-20 22-22-4 10-11 18-22 22z" />
        <path d="M32 34c-8-6-18-7-26-2 8 5 18 6 26 2z" />
        <path d="M32 34c8-6 18-7 26-2-8 5-18 6-26 2z" />
      </svg>
    </div>
  );
}
