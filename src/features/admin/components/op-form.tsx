"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { markNotificationsReadAction, runOpAction, type OpName, type OpState } from "../actions";

const INIT: OpState = { error: null };

/**
 * One button (optionally with a note and a confirm step) that runs an allowlisted op.
 * Hidden `fields` carry ids / values; the server re-validates everything.
 */
export function OpForm({
  op,
  fields,
  label,
  variant = "default",
  noteLabel,
  noteRequired = false,
  confirm,
  doneText,
}: {
  op: OpName;
  fields: Record<string, string>;
  label: string;
  variant?: "default" | "outline" | "destructive";
  noteLabel?: string;
  noteRequired?: boolean;
  confirm?: string;
  doneText?: string;
}) {
  const t = useTranslations("admin.errors");
  const [state, action, pending] = useActionState(runOpAction, INIT);
  const [confirming, setConfirming] = useState(false);
  const uid = useId();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
    setConfirming(false);
  };
  const button = (
    <Button type="submit" size="sm" variant={variant} disabled={pending} aria-busy={pending} className="rounded-full">
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{label}
    </Button>
  );
  return (
    <form key={state.done ? state.at : undefined} onSubmit={submit} className="space-y-2">
      <input type="hidden" name="op" value={op} />
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {noteLabel ? (
        <div className="space-y-1">
          <label htmlFor={`${uid}-note`} className="text-sm font-semibold">{noteLabel}</label>
          <Textarea id={`${uid}-note`} name="note" rows={2} maxLength={1000} required={noteRequired} className="rounded-xl" />
        </div>
      ) : null}
      {confirm && !confirming ? (
        <Button type="button" size="sm" variant={variant} onClick={() => setConfirming(true)} className="rounded-full">{label}</Button>
      ) : confirm ? (
        <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{confirm}</span>
          {button}
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full">{t("cancel")}</Button>
        </div>
      ) : button}
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{t(state.error)}</p> : null}
      <p role="status" className={state.done && doneText ? "text-sm font-medium text-success" : "sr-only"}>{state.done && doneText ? doneText : ""}</p>
    </form>
  );
}

export function MarkAllReadButton({ label }: { label: string }) {
  const t = useTranslations("admin.errors");
  const [state, action, pending] = useActionState(markNotificationsReadAction, INIT);
  return (
    <form action={action}>
      <Button type="submit" size="sm" variant="outline" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{label}
      </Button>
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{t(state.error)}</p> : null}
    </form>
  );
}
