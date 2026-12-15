"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  addAiMemoryAction,
  decideApprovalAction,
  deleteAiMemoryAction,
  deleteKnowledgeAction,
  saveKnowledgeAction,
  setAiConsentAction,
  type AiSettingsState,
  type ApprovalState,
} from "../actions";

const INIT: AiSettingsState = { error: null };
const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function keep(action: (fd: FormData) => void, after?: () => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Include the clicked button (approve vs reject carry their decision as name/value).
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(fd));
    after?.();
  };
}
function Status({ state, done }: { state: AiSettingsState; done?: string }) {
  const t = useTranslations("ai.settings.errors");
  if (state.error) return <p role="alert" className="text-sm font-medium text-destructive">{t(state.error)}</p>;
  return <p role="status" className={state.done && done ? "text-sm font-medium text-success" : "sr-only"}>{state.done && done ? done : ""}</p>;
}

/** First-use opt-in: Gemini stays off until the user chooses (owner decision 2026-12-15). */
export function ConsentChoice() {
  const t = useTranslations("ai.consent");
  const [state, action, pending] = useActionState(setAiConsentAction, INIT);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(["yes", "no"] as const).map((v) => (
          <form key={v} onSubmit={keep(action)}>
            <input type="hidden" name="gemini" value={v} />
            <Button type="submit" variant={v === "yes" ? "default" : "outline"} disabled={pending} className="rounded-full">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : v === "yes" ? <Check aria-hidden className="size-4" /> : <X aria-hidden className="size-4" />}
              {t(v === "yes" ? "allow" : "decline")}
            </Button>
          </form>
        ))}
      </div>
      <Status state={state} />
    </div>
  );
}

export function ConsentSettingsForm({ gemini, memory, geminiAvailable }: { gemini: boolean | null; memory: boolean; geminiAvailable: boolean }) {
  const t = useTranslations("ai.settings");
  const [state, action, pending] = useActionState(setAiConsentAction, INIT);
  const [mem, setMem] = useState(memory ? "yes" : "no");
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="space-y-4">
      <fieldset className="space-y-2" disabled={!geminiAvailable}>
        <legend className="text-sm font-semibold">{t("geminiLegend")}</legend>
        <p id={`${uid}-gh`} className="text-sm text-foreground/75">{geminiAvailable ? t("geminiHelp") : t("geminiUnavailable")}</p>
        {(["yes", "no"] as const).map((v) => (
          <label key={v} className="flex items-center gap-2 text-sm">
            <input type="radio" name="gemini" value={v} defaultChecked={gemini === (v === "yes")} aria-describedby={`${uid}-gh`} className="size-4 accent-primary" />
            {t(v === "yes" ? "geminiOn" : "geminiOff")}
          </label>
        ))}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("memoryLegend")}</legend>
        <p id={`${uid}-mh`} className="text-sm text-foreground/75">{t("memoryHelp")}</p>
        {(["yes", "no"] as const).map((v) => (
          <label key={v} className="flex items-center gap-2 text-sm">
            <input type="radio" name="memory" value={v} checked={mem === v} onChange={() => setMem(v)} aria-describedby={`${uid}-mh`} className="size-4 accent-primary" />
            {t(v === "yes" ? "memoryOn" : "memoryOff")}
          </label>
        ))}
        {memory && mem === "no" ? <p className="text-sm font-semibold text-destructive">{t("memoryOffWarning")}</p> : null}
      </fieldset>
      <Status state={state} done={t("saved")} />
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full px-5">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Save aria-hidden className="size-4" />}{t("save")}
      </Button>
    </form>
  );
}

export function AddMemoryForm() {
  const t = useTranslations("ai.settings");
  const [state, action, pending] = useActionState(addAiMemoryAction, INIT);
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="space-y-2">
      <label htmlFor={`${uid}-c`} className="text-sm font-semibold">{t("addMemory")}</label>
      <Input id={`${uid}-c`} name="content" required maxLength={200} aria-describedby={`${uid}-h`} className="h-11 rounded-xl" />
      <p id={`${uid}-h`} className="text-xs text-muted-foreground">{t("addMemoryHint")}</p>
      <Status state={state} />
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Plus aria-hidden className="size-4" />}{t("remember")}
      </Button>
    </form>
  );
}

export function DeleteMemoryButton({ id, label }: { id: number; label: string }) {
  const t = useTranslations("ai.settings");
  const [state, action, pending] = useActionState(deleteAiMemoryAction, INIT);
  return (
    <form onSubmit={keep(action)}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} aria-label={t("forget", { item: label })} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Trash2 aria-hidden className="size-4" />}
      </Button>
      <Status state={state} />
    </form>
  );
}

const KINDS = ["faq", "policy", "delivery", "catering", "allergens", "other"] as const;

export function KnowledgeForm({ businessId, entry }: { businessId: string; entry?: { id: string; kind: string; title: string; body: string; isPublic: boolean } }) {
  const t = useTranslations("ai.knowledge");
  const [state, action, pending] = useActionState(saveKnowledgeAction, INIT);
  const uid = useId();
  return (
    <form key={entry ? undefined : state.at} onSubmit={keep(action)} className="space-y-3">
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="id" value={entry?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${uid}-k`} className="text-sm font-semibold">{t("kind")}</label>
          <select id={`${uid}-k`} name="kind" defaultValue={entry?.kind ?? "faq"} className={control}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={`${uid}-v`} className="text-sm font-semibold">{t("visibility")}</label>
          <select id={`${uid}-v`} name="isPublic" defaultValue={entry && !entry.isPublic ? "no" : "yes"} className={control}>
            <option value="yes">{t("public")}</option>
            <option value="no">{t("private")}</option>
          </select>
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${uid}-t`} className="text-sm font-semibold">{t("titleLabel")}</label>
        <Input id={`${uid}-t`} name="title" required maxLength={120} defaultValue={entry?.title} className="h-11 rounded-xl" />
      </div>
      <div className="space-y-1">
        <label htmlFor={`${uid}-b`} className="text-sm font-semibold">{t("bodyLabel")}</label>
        <Textarea id={`${uid}-b`} name="body" required maxLength={2000} rows={4} defaultValue={entry?.body} className="rounded-xl" />
      </div>
      <Status state={state} done={t("saved")} />
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Save aria-hidden className="size-4" />}{entry ? t("update") : t("add")}
      </Button>
    </form>
  );
}

export function DeleteKnowledgeButton({ id, title }: { id: string; title: string }) {
  const t = useTranslations("ai.knowledge");
  const [state, action, pending] = useActionState(deleteKnowledgeAction, INIT);
  const [confirming, setConfirming] = useState(false);
  return (
    <form onSubmit={keep(action, () => setConfirming(false))} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {confirming ? (
        <div role="group" aria-label={t("deleteTitle")} className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{t("deleteConfirm", { title })}</span>
          <Button type="submit" size="sm" variant="destructive" disabled={pending} aria-busy={pending} className="rounded-full">
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Trash2 aria-hidden className="size-4" />}{t("delete")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full">{t("keep")}</Button>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)} className="rounded-full">
          <Trash2 aria-hidden className="size-4" />{t("delete")}
        </Button>
      )}
      <Status state={state} />
    </form>
  );
}

/** Approve (two-step) or reject an AI-prepared price change. */
export function ApprovalDecision({ id, from, to, summary }: { id: string; from: string; to: string; summary: string }) {
  const t = useTranslations("ai.approvals");
  const te = useTranslations("ai.approvals.errors");
  const [state, action, pending] = useActionState(decideApprovalAction, { error: null } as ApprovalState);
  const [confirming, setConfirming] = useState(false);
  const uid = useId();
  return (
    <form onSubmit={keep(action, () => setConfirming(false))} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`${uid}-n`} className="text-sm font-semibold">{t("note")}</label>
      <Input id={`${uid}-n`} name="note" maxLength={500} className="h-10 rounded-xl" />
      {confirming ? (
        <div role="group" aria-label={t("confirmTitle")} className="space-y-2 rounded-2xl bg-secondary/60 p-3">
          <p className="text-sm font-semibold">{t("confirmText", { summary, from, to })}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="decision" value="approve" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}{t("confirmApprove")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full">{t("back")}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setConfirming(true)} className="rounded-full">
            <Check aria-hidden className="size-4" />{t("approve")}
          </Button>
          <Button type="submit" name="decision" value="reject" size="sm" variant="outline" disabled={pending} className="rounded-full">
            <X aria-hidden className="size-4" />{t("reject")}
          </Button>
        </div>
      )}
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{te(state.error)}</p> : null}
      <p role="status" className={state.done ? "text-sm font-medium text-success" : "sr-only"}>{state.done ? t(`done.${state.done}`) : ""}</p>
    </form>
  );
}
