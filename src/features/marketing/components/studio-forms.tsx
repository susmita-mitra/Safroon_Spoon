"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Copy, Download, Loader2, Save, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteMarketingDraftAction,
  generateMarketingDraftAction,
  updateMarketingDraftAction,
  type MarketingState,
} from "../actions";

const INIT: MarketingState = { error: null };
const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function keep(action: (fd: FormData) => void, after?: () => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
    after?.();
  };
}

function Status({ state, done }: { state: MarketingState; done?: string }) {
  const t = useTranslations("marketing.errors");
  if (state.error) return <p role="alert" className="text-sm font-medium text-destructive">{t(state.error)}</p>;
  return <p role="status" className={state.done && done ? "text-sm font-medium text-success" : "sr-only"}>{state.done && done ? done : ""}</p>;
}

export function GenerateDraftForm({ businessId }: { businessId: string }) {
  const t = useTranslations("marketing");
  const [state, action, pending] = useActionState(generateMarketingDraftAction, INIT);
  const uid = useId();
  const select = (name: string, options: readonly string[], def: string) => (
    <div className="space-y-1">
      <label htmlFor={`${uid}-${name}`} className="text-sm font-semibold">{t(`fields.${name}`)}</label>
      <select id={`${uid}-${name}`} name={name} defaultValue={def} className={control}>
        {options.map((o) => <option key={o} value={o}>{t(`${name}s.${o}`)}</option>)}
      </select>
    </div>
  );
  return (
    <form onSubmit={keep(action)} className="space-y-3">
      <input type="hidden" name="businessId" value={businessId} />
      <div className="grid gap-3 sm:grid-cols-3">
        {select("channel", ["facebook", "instagram", "whatsapp", "other"], "facebook")}
        {select("language", ["bn", "en", "both"], "bn")}
        {select("tone", ["warm", "festive", "short", "premium"], "warm")}
      </div>
      <div className="space-y-1">
        <label htmlFor={`${uid}-notes`} className="text-sm font-semibold">{t("fields.notes")}</label>
        <Textarea id={`${uid}-notes`} name="notes" maxLength={300} rows={2} placeholder={t("notesHint")} className="rounded-xl" />
      </div>
      <Status state={state} done={t("generated")} />
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Sparkles aria-hidden className="size-4" />}{t("generate")}
      </Button>
    </form>
  );
}

/** Edit, copy, download (.txt) and delete one saved draft. */
export function DraftCard({ id, body, fileName }: { id: string; body: string; fileName: string }) {
  const t = useTranslations("marketing");
  const [saveState, save, saving] = useActionState(updateMarketingDraftAction, INIT);
  const [delState, del, deleting] = useActionState(deleteMarketingDraftAction, INIT);
  const [text, setText] = useState(body);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const uid = useId();

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <form onSubmit={keep(save)} className="space-y-2">
        <input type="hidden" name="id" value={id} />
        <label htmlFor={`${uid}-b`} className="sr-only">{t("draftText")}</label>
        <Textarea id={`${uid}-b`} name="body" required maxLength={4000} rows={6} value={text} onChange={(e) => setText(e.target.value)} className="rounded-xl" />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={saving} aria-busy={saving} className="rounded-full">
            {saving ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Save aria-hidden className="size-4" />}{t("save")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={copy} className="rounded-full">
            <Copy aria-hidden className="size-4" />{copied ? t("copied") : t("copy")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={download} className="rounded-full">
            <Download aria-hidden className="size-4" />{t("download")}
          </Button>
        </div>
        <Status state={saveState} done={t("saved")} />
        <p role="status" className="sr-only">{copied ? t("copied") : ""}</p>
      </form>
      <form onSubmit={keep(del, () => setConfirming(false))} className="space-y-2">
        <input type="hidden" name="id" value={id} />
        {confirming ? (
          <div role="group" aria-label={t("deleteTitle")} className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{t("deleteConfirm")}</span>
            <Button type="submit" size="sm" variant="destructive" disabled={deleting} aria-busy={deleting} className="rounded-full">
              {deleting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Trash2 aria-hidden className="size-4" />}{t("delete")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full">{t("keep")}</Button>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)} className="rounded-full">
            <Trash2 aria-hidden className="size-4" />{t("delete")}
          </Button>
        )}
        <Status state={delState} />
      </form>
    </div>
  );
}
