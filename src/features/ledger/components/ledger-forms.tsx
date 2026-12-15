"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestPayoutAction, setCommissionRateAction, type LedgerFormState } from "../actions";

const INIT: LedgerFormState = { error: null };
function keep(action: (fd: FormData) => void, after?: () => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
    after?.();
  };
}
function Status({ state, done }: { state: LedgerFormState; done: string }) {
  const t = useTranslations("ledger.errors");
  if (state.error) return <p role="alert" className="text-sm font-medium text-destructive">{t(state.error)}</p>;
  return <p role="status" className={state.done ? "text-sm font-medium text-success" : "sr-only"}>{state.done ? done : ""}</p>;
}

/** Two-step SIMULATED payout of the whole balance in one currency. */
export function PayoutButton({ businessId, currency, balanceMinor, balanceLabel }: { businessId: string; currency: string; balanceMinor: number; balanceLabel: string }) {
  const t = useTranslations("ledger");
  const [state, action, pending] = useActionState(requestPayoutAction, INIT);
  const [confirming, setConfirming] = useState(false);
  return (
    <form onSubmit={keep(action, () => setConfirming(false))} className="space-y-2">
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="currency" value={currency} />
      <input type="hidden" name="expected" value={balanceMinor} />
      {confirming ? (
        <div role="group" aria-label={t("confirmTitle")} className="space-y-2 rounded-2xl bg-secondary/60 p-3">
          <p className="text-sm font-semibold">{t("confirmText", { amount: balanceLabel })}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}{t("confirm")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full"><X aria-hidden className="size-4" />{t("cancel")}</Button>
          </div>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={balanceMinor <= 0 || pending} onClick={() => setConfirming(true)} className="rounded-full">
          {t("requestPayout")}
        </Button>
      )}
      <Status state={state} done={t("payoutDone")} />
    </form>
  );
}

export function CommissionRateForm({ currentPercent }: { currentPercent: string }) {
  const t = useTranslations("ledger.admin");
  const [state, action, pending] = useActionState(setCommissionRateAction, INIT);
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
      <div className="space-y-1.5">
        <label htmlFor={`${uid}-p`} className="text-sm font-semibold">{t("newRate")}</label>
        <Input id={`${uid}-p`} name="percent" required inputMode="decimal" defaultValue={currentPercent} className="h-10 rounded-xl" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${uid}-n`} className="text-sm font-semibold">{t("note")}</label>
        <Input id={`${uid}-n`} name="note" maxLength={300} className="h-10 rounded-xl" />
      </div>
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{t("save")}
      </Button>
      <div className="sm:col-span-3"><Status state={state} done={t("saved")} /><p className="text-xs text-muted-foreground">{t("hint")}</p></div>
    </form>
  );
}
