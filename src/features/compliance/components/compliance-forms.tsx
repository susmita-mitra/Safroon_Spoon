"use client";

import { startTransition, useActionState, useId, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  logTemperatureAction,
  reviewRecordAction,
  saveChecklistAction,
  saveRequirementAction,
  saveUnitAction,
  submitRecordAction,
  type ComplianceFormState,
} from "../actions";
import { CHECKLIST_ITEMS, REVIEW_DECISIONS, type ChecklistItem, type ReviewDecision } from "../constants";

const INIT: ComplianceFormState = { error: null };
const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** Submit without React's automatic form reset (keeps what was typed on error). */
function keep(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

function Status({ state, doneLabel }: { state: ComplianceFormState; doneLabel: string }) {
  const t = useTranslations("compliance.errors");
  if (state.error) return <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{t(state.error)}</p>;
  return <p role="status" className={state.done ? "text-sm font-medium text-success" : "sr-only"}>{state.done ? doneLabel : ""}</p>;
}

function Field({ id, label, hint, children, className }: { id: string; label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
      {children}
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Submit({ pending, children, size = "lg", variant }: { pending: boolean; children: ReactNode; size?: "lg" | "sm"; variant?: "default" | "outline" }) {
  return (
    <Button type="submit" size={size} variant={variant} disabled={pending} aria-busy={pending} className="rounded-full px-5">
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
      {children}
    </Button>
  );
}

// ---------------------------------------------------------------- kitchen: submit record
export function RecordForm({
  businessId,
  requirementId,
  needsDocument,
  hasDocument,
  locked,
  initial,
}: {
  businessId: string;
  requirementId: string;
  needsDocument: boolean;
  hasDocument: boolean;
  locked: boolean;
  initial: { referenceNumber: string; issuedOn: string; expiresOn: string; kitchenNote: string };
}) {
  const t = useTranslations("compliance.record");
  const [state, action, pending] = useActionState(submitRecordAction, INIT);
  const uid = useId();
  if (locked) return <p className="text-sm text-muted-foreground">{t("locked")}</p>;
  return (
    <form key={state.at} onSubmit={keep(action)} className="space-y-4">
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="requirementId" value={requirementId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`${uid}-ref`} label={t("reference")}>
          <Input id={`${uid}-ref`} name="referenceNumber" maxLength={80} defaultValue={initial.referenceNumber} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-iss`} label={t("issuedOn")}>
          <Input id={`${uid}-iss`} name="issuedOn" type="date" defaultValue={initial.issuedOn} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-exp`} label={t("expiresOn")}>
          <Input id={`${uid}-exp`} name="expiresOn" type="date" defaultValue={initial.expiresOn} className="h-11 rounded-xl" />
        </Field>
      </div>
      <Field id={`${uid}-doc`} label={needsDocument ? t("document") : t("documentOptional")} hint={hasDocument ? t("documentReplaceHint") : t("documentHint")}>
        <input
          id={`${uid}-doc`}
          name="document"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          aria-describedby={`${uid}-doc-hint`}
          className="block w-full text-sm text-foreground file:me-3 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:font-semibold file:text-secondary-foreground"
        />
      </Field>
      <Field id={`${uid}-note`} label={t("note")} hint={needsDocument ? undefined : t("noteHint")}>
        <Textarea id={`${uid}-note`} name="kitchenNote" maxLength={1000} rows={2} defaultValue={initial.kitchenNote} aria-describedby={needsDocument ? undefined : `${uid}-note-hint`} className="rounded-xl" />
      </Field>
      <Status state={state} doneLabel={t("submitted")} />
      <Submit pending={pending}>{t("submit")}</Submit>
    </form>
  );
}

// ---------------------------------------------------------------- kitchen: temperature
export function UnitForm({ businessId }: { businessId: string }) {
  const t = useTranslations("compliance.temperature");
  const [state, action, pending] = useActionState(saveUnitAction, INIT);
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="grid gap-3 sm:grid-cols-[1.4fr_0.8fr_0.8fr_auto] sm:items-end">
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="unitId" value="" />
      <Field id={`${uid}-n`} label={t("unitName")}>
        <Input id={`${uid}-n`} name="name" required maxLength={60} placeholder={t("unitPlaceholder")} className="h-11 rounded-xl" />
      </Field>
      <Field id={`${uid}-min`} label={t("min")}>
        <Input id={`${uid}-min`} name="min" required inputMode="decimal" defaultValue="0" className="h-11 rounded-xl" />
      </Field>
      <Field id={`${uid}-max`} label={t("max")}>
        <Input id={`${uid}-max`} name="max" required inputMode="decimal" defaultValue="5" className="h-11 rounded-xl" />
      </Field>
      <Submit pending={pending} variant="outline">{t("addUnit")}</Submit>
      <div className="sm:col-span-4"><Status state={state} doneLabel={t("unitSaved")} /></div>
    </form>
  );
}

export function LogTemperatureForm({ units }: { units: { id: string; label: string }[] }) {
  const t = useTranslations("compliance.temperature");
  const [state, action, pending] = useActionState(logTemperatureAction, INIT);
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="grid gap-3 sm:grid-cols-[1.4fr_0.8fr_1.4fr_auto] sm:items-end">
      <Field id={`${uid}-u`} label={t("unit")}>
        <select id={`${uid}-u`} name="unitId" required className={control}>
          {units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
        </select>
      </Field>
      <Field id={`${uid}-r`} label={t("reading")}>
        <Input id={`${uid}-r`} name="reading" required inputMode="decimal" className="h-11 rounded-xl" />
      </Field>
      <Field id={`${uid}-note`} label={t("note")}>
        <Input id={`${uid}-note`} name="note" maxLength={300} className="h-11 rounded-xl" />
      </Field>
      <Submit pending={pending}>{t("log")}</Submit>
      <div className="sm:col-span-4">
        {state.done && state.inRange === false ? (
          <p role="alert" className="rounded-xl bg-warning p-3 text-sm font-semibold text-warning-foreground">{t("outOfRange")}</p>
        ) : (
          <Status state={state} doneLabel={t("logged")} />
        )}
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- kitchen: daily checklist
export function ChecklistForm({ businessId, done, note }: { businessId: string; done: ChecklistItem[]; note: string }) {
  const t = useTranslations("compliance.checklist");
  const [state, action, pending] = useActionState(saveChecklistAction, INIT);
  const uid = useId();
  return (
    <form onSubmit={keep(action)} className="space-y-4">
      <input type="hidden" name="businessId" value={businessId} />
      <fieldset>
        <legend className="sr-only">{t("title")}</legend>
        <ul className="grid gap-2 sm:grid-cols-2">
          {CHECKLIST_ITEMS.map((k) => (
            <li key={k}>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-muted/60 p-3 has-[:checked]:bg-secondary has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring">
                <input type="checkbox" name="items" value={k} defaultChecked={done.includes(k)} className="mt-0.5 size-5 accent-primary" />
                <span className="text-sm text-foreground">{t(`items.${k}`)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <Field id={`${uid}-n`} label={t("note")}>
        <Input id={`${uid}-n`} name="note" maxLength={500} defaultValue={note} className="h-11 rounded-xl" />
      </Field>
      <Status state={state} doneLabel={t("saved")} />
      <Submit pending={pending} variant="outline">{t("save")}</Submit>
    </form>
  );
}

// ---------------------------------------------------------------- reviewer
export function ReviewForm({ recordId, allowed, label }: { recordId: string; allowed: ReviewDecision[]; label: string }) {
  const t = useTranslations("compliance.review");
  const ts = useTranslations("compliance.status");
  const [state, action, pending] = useActionState(reviewRecordAction, INIT);
  const uid = useId();
  if (!allowed.length) return null;
  return (
    <form key={state.at} onSubmit={keep(action)} className="space-y-3" aria-label={t("formLabel", { name: label })}>
      <input type="hidden" name="recordId" value={recordId} />
      <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
        <Field id={`${uid}-d`} label={t("decision")}>
          <select id={`${uid}-d`} name="decision" className={control} defaultValue={allowed[0]}>
            {REVIEW_DECISIONS.filter((d) => allowed.includes(d)).map((d) => <option key={d} value={d}>{ts(d)}</option>)}
          </select>
        </Field>
        <Field id={`${uid}-n`} label={t("note")} hint={t("noteHint")}>
          <Textarea id={`${uid}-n`} name="note" maxLength={1000} rows={2} aria-describedby={`${uid}-n-hint`} className="rounded-xl" />
        </Field>
      </div>
      <Status state={state} doneLabel={t("saved")} />
      <Submit pending={pending} size="sm">{t("submit")}</Submit>
    </form>
  );
}

export interface RequirementValues {
  id: string; code: string; title: string; titleBn: string; description: string; descriptionBn: string; appliesTo: string;
  needsDocument: boolean; sourceTitle: string; sourceUrl: string; sourceCheckedOn: string; confidence: string; isActive: boolean; sortOrder: number;
}

export function RequirementForm({ initial }: { initial?: RequirementValues }) {
  const t = useTranslations("compliance.admin");
  const [state, action, pending] = useActionState(saveRequirementAction, INIT);
  const uid = useId();
  const v = initial;
  return (
    <form key={v ? undefined : state.at} onSubmit={keep(action)} className="space-y-4">
      <input type="hidden" name="id" value={v?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`${uid}-code`} label={t("code")} hint={t("codeHint")}>
          {v ? (
            <>
              <input type="hidden" name="code" value={v.code} />
              <Input id={`${uid}-code`} value={v.code} readOnly aria-describedby={`${uid}-code-hint`} className="h-11 rounded-xl bg-muted" />
            </>
          ) : (
            <Input id={`${uid}-code`} name="code" required pattern="[a-z0-9_]{2,40}" aria-describedby={`${uid}-code-hint`} className="h-11 rounded-xl" />
          )}
        </Field>
        <Field id={`${uid}-ap`} label={t("appliesTo")}>
          <select id={`${uid}-ap`} name="appliesTo" defaultValue={v?.appliesTo ?? "all"} className={control}>
            {(["all", "packaged", "catering"] as const).map((a) => <option key={a} value={a}>{t(`applies.${a}`)}</option>)}
          </select>
        </Field>
        <Field id={`${uid}-sort`} label={t("sortOrder")}>
          <Input id={`${uid}-sort`} name="sortOrder" type="number" min={0} max={32000} defaultValue={v?.sortOrder ?? 100} className="h-11 rounded-xl" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${uid}-t`} label={t("titleEn")}><Input id={`${uid}-t`} name="title" required maxLength={120} defaultValue={v?.title} className="h-11 rounded-xl" /></Field>
        <Field id={`${uid}-tb`} label={t("titleBn")}><Input id={`${uid}-tb`} name="titleBn" maxLength={120} defaultValue={v?.titleBn} className="h-11 rounded-xl" /></Field>
        <Field id={`${uid}-d`} label={t("descriptionEn")}><Textarea id={`${uid}-d`} name="description" required maxLength={1000} rows={4} defaultValue={v?.description} className="rounded-xl" /></Field>
        <Field id={`${uid}-db`} label={t("descriptionBn")}><Textarea id={`${uid}-db`} name="descriptionBn" maxLength={1000} rows={4} defaultValue={v?.descriptionBn} className="rounded-xl" /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr_10rem_9rem]">
        <Field id={`${uid}-st`} label={t("sourceTitle")}><Input id={`${uid}-st`} name="sourceTitle" required maxLength={200} defaultValue={v?.sourceTitle} className="h-11 rounded-xl" /></Field>
        <Field id={`${uid}-su`} label={t("sourceUrl")}><Input id={`${uid}-su`} name="sourceUrl" type="url" required pattern="https://.*" maxLength={500} defaultValue={v?.sourceUrl} className="h-11 rounded-xl" /></Field>
        <Field id={`${uid}-sc`} label={t("checkedOn")}><Input id={`${uid}-sc`} name="sourceCheckedOn" type="date" required defaultValue={v?.sourceCheckedOn} className="h-11 rounded-xl" /></Field>
        <Field id={`${uid}-c`} label={t("confidence")}>
          <select id={`${uid}-c`} name="confidence" defaultValue={v?.confidence ?? "medium"} className={control}>
            <option value="high">{t("conf.high")}</option>
            <option value="medium">{t("conf.medium")}</option>
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="needsDocument" defaultChecked={v?.needsDocument ?? true} className="size-5 accent-primary" />{t("needsDocument")}</label>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="isActive" defaultChecked={v?.isActive ?? true} className="size-5 accent-primary" />{t("active")}</label>
      </div>
      <Status state={state} doneLabel={t("saved")} />
      <Submit pending={pending} size="sm">{v ? t("save") : t("create")}</Submit>
    </form>
  );
}
