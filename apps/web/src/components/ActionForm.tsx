"use client";
import { useActionState, useTransition, type FormEvent, type ReactNode } from "react";
import { useI18n } from "@/components/I18nProvider";
import { btn, Notice } from "@/components/ui";
import type { ActionState } from "@/lib/types";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * A form wired to a server action. Shows the translated error or success
 * message, disables the button while saving, and keeps what the user typed
 * when the action reports an error.
 */
export function ActionForm({
  action,
  submitLabel,
  children,
  className = "grid gap-4",
  successMessage,
  variant = "primary",
}: {
  action: Action;
  submitLabel: string;
  children: ReactNode;
  className?: string;
  successMessage?: string;
  variant?: "primary" | "outline" | "danger";
}) {
  const { t } = useI18n();
  const [state, run] = useActionState(action, null);
  const [pending, start] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(() => run(data));
  }

  const errors = t.errors as Record<string, string>;
  return (
    <form onSubmit={onSubmit} className={className} noValidate={false}>
      {state?.error ? <Notice tone="error">{errors[state.error] ?? errors.generic}</Notice> : null}
      {state?.ok ? <Notice tone="success">{successMessage ?? t.common.saved}</Notice> : null}
      {children}
      <div>
        <button type="submit" className={btn(variant)} disabled={pending}>
          {pending ? t.common.working : submitLabel}
        </button>
      </div>
    </form>
  );
}
