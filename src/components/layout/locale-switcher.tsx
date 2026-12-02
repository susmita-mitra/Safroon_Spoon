"use client";

import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Languages } from "lucide-react";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/i18n/config";
import { setLocaleAction } from "@/features/i18n/actions";
import { cn } from "@/lib/utils";

/**
 * EN / বাংলা switch. It's a <form> posting to a Server Action, so it works even
 * before hydration and with JS disabled; semantically a radiogroup
 * (arrow keys move the selection).
 */
export function LocaleSwitcher({ className, tone = "default" }: { className?: string; tone?: "default" | "inverse" }) {
  const t = useTranslations("nav");
  return (
    <form action={setLocaleAction} className={className}>
      <Options tone={tone} label={t("language")} />
    </form>
  );
}

function Options({ tone, label }: { tone: "default" | "inverse"; label: string }) {
  const locale = useLocale() as Locale;
  const { pending } = useFormStatus();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-busy={pending}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border p-0.5 text-sm",
        tone === "inverse" ? "border-white/20" : "border-border",
        pending && "opacity-70",
      )}
    >
      <Languages aria-hidden className="ml-1.5 size-3.5 opacity-60" />
      {LOCALES.map((l) => {
        const active = l === locale;
        return (
          <button
            key={l}
            type="submit"
            name="locale"
            value={l}
            role="radio"
            aria-checked={active}
            lang={l}
            disabled={pending}
            tabIndex={active ? 0 : -1}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              e.preventDefault();
              const next = LOCALES[(LOCALES.indexOf(l) + 1) % LOCALES.length];
              const btn = e.currentTarget.form?.querySelector<HTMLButtonElement>(`button[value="${next}"]`);
              if (btn) e.currentTarget.form?.requestSubmit(btn);
            }}
            className={cn(
              "rounded-full px-2.5 py-1 font-medium transition-colors duration-150",
              active
                ? "bg-primary text-primary-foreground"
                : tone === "inverse"
                  ? "text-surface-inverse-foreground/80 hover:text-surface-inverse-foreground"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            {l === "en" ? "EN" : LOCALE_LABELS[l].native}
          </button>
        );
      })}
    </div>
  );
}
