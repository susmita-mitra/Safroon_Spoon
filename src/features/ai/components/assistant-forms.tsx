"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Send, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { askAssistantAction, deleteAiConversationAction, type AiFormState } from "../actions";

const INIT: AiFormState = { error: null };
const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function keep(action: (fd: FormData) => void, after?: () => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
    after?.();
  };
}
function ErrorLine({ state }: { state: AiFormState }) {
  const t = useTranslations("ai.errors");
  return <p role="alert" className={state.error ? "text-sm font-medium text-destructive" : "sr-only"}>{state.error ? t(state.error) : ""}</p>;
}

export interface AskFormProps {
  conversationId: string | null;
  agents: readonly string[];
  kitchens: { id: string; name: string }[];
  defaultKitchenId: string | null;
}

/** Question box. The server re-derives every permission; the pickers are conveniences. */
export function AskForm({ conversationId, agents, kitchens, defaultKitchenId }: AskFormProps) {
  const t = useTranslations("ai");
  const [state, action, pending] = useActionState(askAssistantAction, INIT);
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="space-y-3" aria-busy={pending}>
      <input type="hidden" name="conversationId" value={conversationId ?? ""} />
      <label htmlFor={`${uid}-m`} className="text-sm font-semibold">{t("question")}</label>
      <Textarea id={`${uid}-m`} name="message" required maxLength={2000} rows={3} aria-describedby={`${uid}-h`} className="rounded-xl" placeholder={t("placeholder")} />
      <p id={`${uid}-h`} className="text-xs text-muted-foreground">{t("hint")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${uid}-a`} className="text-sm font-semibold">{t("agentLabel")}</label>
          <select id={`${uid}-a`} name="agent" defaultValue="auto" className={control}>
            <option value="auto">{t("agents.auto")}</option>
            {agents.map((a) => <option key={a} value={a}>{t(`agents.${a}`)}</option>)}
          </select>
        </div>
        {kitchens.length > 1 ? (
          <div className="space-y-1">
            <label htmlFor={`${uid}-k`} className="text-sm font-semibold">{t("kitchenLabel")}</label>
            <select id={`${uid}-k`} name="kitchenId" defaultValue={defaultKitchenId ?? ""} className={control}>
              {kitchens.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </div>
        ) : (
          <input type="hidden" name="kitchenId" value={defaultKitchenId ?? ""} />
        )}
      </div>
      <ErrorLine state={state} />
      <p role="status" className={pending ? "text-sm text-foreground/75" : "sr-only"}>{pending ? t("thinking") : ""}</p>
      <Button type="submit" disabled={pending} className="rounded-full px-5">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
        {t("ask")}
      </Button>
    </form>
  );
}

/** Two-step delete of one chat (messages go with it; run metadata stays without content). */
export function DeleteConversationButton({ conversationId }: { conversationId: string }) {
  const t = useTranslations("ai");
  const [state, action, pending] = useActionState(deleteAiConversationAction, INIT);
  const [confirming, setConfirming] = useState(false);
  return (
    <form onSubmit={keep(action)} className="space-y-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      {confirming ? (
        <div role="group" aria-label={t("deleteTitle")} className="space-y-2 rounded-2xl bg-secondary/60 p-3">
          <p className="text-sm font-semibold">{t("deleteConfirm")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" variant="destructive" disabled={pending} aria-busy={pending} className="rounded-full">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Trash2 aria-hidden className="size-4" />}{t("delete")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full">
              <X aria-hidden className="size-4" />{t("keep")}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)} className="rounded-full">
          <Trash2 aria-hidden className="size-4" />{t("deleteChat")}
        </Button>
      )}
      <ErrorLine state={state} />
    </form>
  );
}
