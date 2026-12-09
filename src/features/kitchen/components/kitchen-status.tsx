"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { submitForReviewAction, type KitchenFormState } from "../actions";

/** Draft kitchens: ask for listing review (approval itself is Phase 5 moderation). */
export function SubmitForReview({ businessId }: { businessId: string }) {
  const t = useTranslations("dashboard.status");
  const te = useTranslations("dashboard.errors");
  const [state, action, pending] = useActionState<KitchenFormState, FormData>(submitForReviewAction, { error: null });
  if (state.done) return <p role="status" className="text-sm font-semibold">{t("submitted")}</p>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="businessId" value={businessId} />
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full">{t("submit")}</Button>
      {state.error ? <p role="status" className="text-sm font-medium text-destructive">{te(state.error)}</p> : null}
    </form>
  );
}
