"use client";

import { startTransition, useActionState, useId, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveContentAction, type CmsState } from "../cms-actions";

/** Edit one text key in English and Bengali. Placeholders like {name} must stay. */
export function ContentEditor({ k, en, bn, edited }: { k: string; en: string; bn: string; edited: boolean }) {
  const t = useTranslations("admin.content");
  const [state, action, pending] = useActionState(saveContentAction, { error: null } as CmsState);
  const uid = useId();
  const rows = (s: string) => Math.min(8, Math.max(2, Math.ceil(s.length / 70)));
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(fd));
  };
  return (
    <form key={state.done === "reset" ? state.at : undefined} onSubmit={submit} className="space-y-3">
      <input type="hidden" name="key" value={k} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${uid}-en`} className="text-xs font-semibold text-foreground/75">English</label>
          <Textarea id={`${uid}-en`} name="en" defaultValue={en} rows={rows(en)} maxLength={5000} className="rounded-xl" />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${uid}-bn`} className="text-xs font-semibold text-foreground/75">বাংলা</label>
          <Textarea id={`${uid}-bn`} name="bn" lang="bn" defaultValue={bn} rows={rows(bn)} maxLength={5000} className="rounded-xl" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" name="intent" value="save" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Save aria-hidden className="size-4" />}{t("save")}
        </Button>
        {edited ? (
          <Button type="submit" name="intent" value="reset" size="sm" variant="outline" disabled={pending} className="rounded-full">
            <RotateCcw aria-hidden className="size-4" />{t("reset")}
          </Button>
        ) : null}
        {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{t(`errors.${state.error}`)}</p> : null}
        <p role="status" className={state.done ? "text-sm font-medium text-success" : "sr-only"}>{state.done ? t(state.done) : ""}</p>
      </div>
    </form>
  );
}
