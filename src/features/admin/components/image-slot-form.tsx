"use client";

import { startTransition, useActionState, useId, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Loader2, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveSiteImageAction, type ImageState } from "../image-actions";

/** Upload a replacement photo for one slot, or go back to the bundled default. */
export function ImageSlotForm({ slot, edited }: { slot: string; edited: boolean }) {
  const t = useTranslations("admin.images");
  const [state, action, pending] = useActionState(saveSiteImageAction, { error: null } as ImageState);
  const id = useId();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(fd));
  };
  return (
    <form key={state.at} onSubmit={submit} className="space-y-2">
      <input type="hidden" name="slot" value={slot} />
      <label htmlFor={id} className="text-xs font-semibold text-foreground/75">{t("choose")}</label>
      <input id={id} type="file" name="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm file:me-3 file:rounded-full file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-semibold" />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" name="intent" value="save" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}{t("upload")}
        </Button>
        {edited ? (
          <Button type="submit" name="intent" value="reset" size="sm" variant="outline" disabled={pending} className="rounded-full">
            <RotateCcw aria-hidden className="size-4" />{t("reset")}
          </Button>
        ) : null}
      </div>
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{t(`errors.${state.error}`)}</p> : null}
      <p role="status" className={state.done ? "text-sm font-medium text-success" : "sr-only"}>{state.done ? t(state.done === "reset" ? "resetDone" : "saved") : ""}</p>
    </form>
  );
}
