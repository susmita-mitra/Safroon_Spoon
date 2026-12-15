"use client";

import { startTransition, useActionState, useEffect, useId, useRef, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Loader2, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { markReadAction, openOrderConversationAction, sendMessageAction, startGeneralConversationAction, type MessageFormState } from "../actions";

const INIT: MessageFormState = { error: null };
function keep(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}
function ErrorLine({ state }: { state: MessageFormState }) {
  const t = useTranslations("messages.errors");
  return <p role="alert" className={state.error ? "text-sm font-medium text-destructive" : "sr-only"}>{state.error ? t(state.error) : ""}</p>;
}

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const t = useTranslations("messages");
  const [state, action, pending] = useActionState(sendMessageAction, INIT);
  const uid = useId();
  return (
    <form key={state.at} onSubmit={keep(action)} className="space-y-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <label htmlFor={`${uid}-b`} className="text-sm font-semibold">{t("yourMessage")}</label>
      <Textarea id={`${uid}-b`} name="body" required maxLength={2000} rows={3} className="rounded-xl" />
      <ErrorLine state={state} />
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full px-5">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
        {t("send")}
      </Button>
    </form>
  );
}

export function OpenOrderConversationButton({ orderId, label }: { orderId: string; label: string }) {
  const [state, action, pending] = useActionState(openOrderConversationAction, INIT);
  return (
    <form onSubmit={keep(action)} className="space-y-1">
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" variant="outline" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <MessageSquare aria-hidden className="size-4" />}
        {label}
      </Button>
      <ErrorLine state={state} />
    </form>
  );
}

export function StartInquiryForm({ businessId }: { businessId: string }) {
  const t = useTranslations("messages");
  const [state, action, pending] = useActionState(startGeneralConversationAction, INIT);
  const uid = useId();
  return (
    <form onSubmit={keep(action)} className="space-y-3">
      <input type="hidden" name="businessId" value={businessId} />
      <label htmlFor={`${uid}-b`} className="text-sm font-semibold">{t("yourQuestion")}</label>
      <Textarea id={`${uid}-b`} name="body" required maxLength={2000} rows={4} aria-describedby={`${uid}-h`} className="rounded-xl" />
      <p id={`${uid}-h`} className="text-xs text-muted-foreground">{t("inquiryHint")}</p>
      <ErrorLine state={state} />
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full px-5">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
        {t("sendQuestion")}
      </Button>
    </form>
  );
}

/** Marks the thread read once it is shown (an effect — never a write during render). */
export function MarkRead({ conversationId, unread }: { conversationId: string; unread: boolean }) {
  const done = useRef(false);
  useEffect(() => {
    if (!unread || done.current) return;
    done.current = true;
    void markReadAction(conversationId);
  }, [conversationId, unread]);
  return null;
}
