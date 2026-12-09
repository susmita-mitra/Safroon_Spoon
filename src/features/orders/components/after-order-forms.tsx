"use client";

import { useActionState, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, RotateCcw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  decideRefundAction,
  reorderAction,
  replyReviewAction,
  requestRefundAction,
  submitReviewAction,
  type OrderFormState,
} from "../actions";
import { cn } from "@/lib/utils";

const INIT: OrderFormState = { error: null };

function Status({ state, doneText }: { state: OrderFormState; doneText?: string }) {
  const te = useTranslations("orders.errors");
  return (
    <p role="status" className={state.error ? "text-sm font-medium text-destructive" : state.done && doneText ? "text-sm font-medium text-success" : "sr-only"}>
      {state.error ? te(state.error) : state.done && doneText ? doneText : ""}
    </p>
  );
}

/** Verified review (completed orders only; the database enforces it). Stars are a native radio group. */
export function ReviewForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.review");
  const [state, action, pending] = useActionState(submitReviewAction, INIT);
  const [rating, setRating] = useState(0);
  const bodyId = useId();
  if (state.done) return <p role="status" className="font-medium text-success">{t("thanks")}</p>;
  return (
    <form action={action} className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset>
        <legend className="font-display text-xl text-primary">{t("title")}</legend>
        <p className="text-sm text-muted-foreground">{t("verifiedNote")}</p>
        <div className="mt-3 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-md p-1 has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring">
              <input type="radio" name="rating" value={n} required checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <Star aria-hidden className={cn("size-8 transition-colors", n <= rating ? "fill-highlight text-highlight-foreground" : "text-muted-foreground")} />
              <span className="sr-only">{t("stars", { count: n })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor={bodyId} className="text-sm font-semibold">{t("body")} <span className="font-normal text-muted-foreground">({t("optional")})</span></label>
        <Textarea id={bodyId} name="body" rows={3} maxLength={1000} className="rounded-xl bg-background text-base" />
        <p className="text-xs text-muted-foreground">{t("nameNote")}</p>
      </div>
      <Button type="submit" disabled={pending || rating === 0} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        {t("submit")}
      </Button>
      <Status state={state} />
    </form>
  );
}

export function RefundRequestForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.refund");
  const [state, action, pending] = useActionState(requestRefundAction, INIT);
  const [open, setOpen] = useState(false);
  const reasonId = useId();
  if (state.done) return <p role="status" className="font-medium text-success">{t("sent")}</p>;
  if (!open) return <Button type="button" variant="outline" className="rounded-full" onClick={() => setOpen(true)}>{t("request")}</Button>;
  return (
    <form action={action} className="space-y-3 rounded-3xl bg-card p-6 ring-1 ring-border">
      <input type="hidden" name="orderId" value={orderId} />
      <label htmlFor={reasonId} className="font-display text-xl text-primary">{t("title")}</label>
      <p className="text-sm text-muted-foreground">{t("note")}</p>
      <Textarea id={reasonId} name="reason" rows={3} minLength={5} maxLength={1000} required className="rounded-xl bg-background text-base" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full">{t("send")}</Button>
        <Button type="button" variant="ghost" className="rounded-full" onClick={() => setOpen(false)}>{t("cancel")}</Button>
      </div>
      <Status state={state} />
    </form>
  );
}

export function ReorderButton({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.detail");
  const [state, action, pending] = useActionState(reorderAction, INIT);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <RotateCcw aria-hidden className="size-4" />}
        {t("reorder")}
      </Button>
      <Status state={state} />
    </form>
  );
}

/** Kitchen decides a refund request. */
export function RefundDecisionForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.refund");
  const [state, action, pending] = useActionState(decideRefundAction, INIT);
  const noteId = useId();
  if (state.done) return <p role="status" className="text-sm font-medium text-success">{t("decided")}</p>;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <label htmlFor={noteId} className="block text-sm font-semibold">{t("decisionNote")}</label>
      <input id={noteId} name="note" maxLength={500} className="h-10 w-full rounded-xl border border-input bg-background px-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="approve" size="sm" disabled={pending} className="rounded-full">{t("approve")}</Button>
        <Button type="submit" name="decision" value="decline" size="sm" variant="outline" disabled={pending} className="rounded-full">{t("decline")}</Button>
      </div>
      <Status state={state} />
    </form>
  );
}

/** Kitchen replies once to a review. */
export function ReplyForm({ reviewId }: { reviewId: string }) {
  const t = useTranslations("orders.review");
  const [state, action, pending] = useActionState(replyReviewAction, INIT);
  const replyId = useId();
  if (state.done) return <p role="status" className="text-sm font-medium text-success">{t("replied")}</p>;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="reviewId" value={reviewId} />
      <label htmlFor={replyId} className="block text-sm font-semibold">{t("replyLabel")}</label>
      <Textarea id={replyId} name="reply" rows={2} maxLength={1000} required className="rounded-xl bg-background text-base" />
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">{t("reply")}</Button>
      <Status state={state} />
    </form>
  );
}
