"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Heart, Loader2 } from "lucide-react";
import { toggleFavoriteAction, type ActionState } from "../actions";
import { cn } from "@/lib/utils";

/**
 * Save / unsave toggle. A <form> posting to a Server Action, so it works before
 * hydration and without JavaScript (ADR-012). While the request is in flight the
 * button already shows the intended state; the server's answer then replaces it.
 */
export function SaveToggle({
  kind,
  slug,
  name,
  saved,
  variant,
}: {
  kind: "dish" | "kitchen";
  slug: string;
  name: string;
  saved: boolean;
  variant: "icon" | "full";
}) {
  const t = useTranslations("customers.save");
  const te = useTranslations("customers.errors");
  const [state, action, pending] = useActionState<ActionState, FormData>(toggleFavoriteAction, { error: null });
  const shown = pending ? !saved : saved;
  const label = kind === "dish" ? t("saveDish", { name }) : t("saveKitchen", { name });

  return (
    <form action={action} className={cn(variant === "icon" ? "relative z-10" : "flex flex-col items-start gap-1")}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="intent" value={saved ? "remove" : "save"} />
      <button
        type="submit"
        aria-pressed={shown}
        aria-label={variant === "icon" ? label : undefined}
        title={variant === "icon" ? label : undefined}
        disabled={pending}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150",
          "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-wait",
          variant === "icon"
            ? "size-10 rounded-full bg-card/95 text-primary shadow-soft ring-1 ring-border backdrop-blur hover:bg-card"
            : "h-11 rounded-full px-5 ring-1",
          variant === "full" && (shown ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-primary ring-border hover:bg-secondary"),
        )}
      >
        {pending && variant === "full" ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <Heart aria-hidden className={cn("size-4", shown && "fill-current", variant === "icon" && shown && "text-brand")} />
        )}
        {variant === "full" ? (
          <span>
            {t("save")}
            <span className="sr-only"> {name}</span>
          </span>
        ) : null}
      </button>
      <span role="status" className={cn(state.error ? "text-sm font-medium text-destructive" : "sr-only", variant === "icon" && state.error && "absolute top-12 right-0 w-48 rounded-lg bg-card p-2 text-xs shadow-soft ring-1 ring-border")}>
        {state.error ? te(state.error) : ""}
      </span>
    </form>
  );
}
