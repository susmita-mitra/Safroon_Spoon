"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ChefHat, Loader2, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoSignInAction, type DemoState } from "./actions";

export function DemoButtons() {
  const t = useTranslations("demo");
  const [state, action, pending] = useActionState(demoSignInAction, { error: null } as DemoState);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {(["customer", "chef"] as const).map((role) => (
          <form key={role} action={action}>
            <input type="hidden" name="role" value={role} />
            <Button type="submit" size="lg" variant={role === "customer" ? "default" : "outline"} disabled={pending} aria-busy={pending} className="rounded-full px-6">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : role === "customer" ? <ShoppingBag aria-hidden className="size-4" /> : <ChefHat aria-hidden className="size-4" />}
              {t(role === "customer" ? "asCustomer" : "asChef")}
            </Button>
          </form>
        ))}
      </div>
      {state.error ? <p role="alert" className="font-medium text-destructive">{t(`errors.${state.error}`)}</p> : null}
    </div>
  );
}
