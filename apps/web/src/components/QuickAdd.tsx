"use client";

/**
 * Buttons that add a set amount to a number field, so a seller with busy
 * hands can enter stock with a few taps instead of typing each weight.
 */
export function QuickAdd({ target, steps, label }: { target: string; steps: number[]; label: string }) {
  function add(n: number) {
    const input = document.getElementById(target) as HTMLInputElement | null;
    if (!input) return;
    const next = n === 0 ? "" : String(Math.round(((Number(input.value) || 0) + n) * 100) / 100);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted">{label}</span>
      {steps.map((n) => (
        <button key={n} type="button" onClick={() => add(n)} className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold tabular-nums hover:bg-olive-soft" dir="ltr">
          +{n}
        </button>
      ))}
      <button type="button" onClick={() => add(0)} className="rounded-full px-2 py-1 text-xs text-muted underline underline-offset-2">0</button>
    </div>
  );
}
