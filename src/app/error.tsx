"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/** Route-level error boundary. Shows no internals; digest is for server-log correlation. */
export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations();
  useEffect(() => {
    console.error(error.digest ?? "client-error");
  }, [error]);
  return (
    <main id="main" className="flex min-h-svh flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="font-display text-display-lg text-primary">{t("errors.errorTitle")}</h1>
      <p className="max-w-md text-lg text-foreground/75">{t("errors.errorBody")}</p>
      {error.digest ? <p className="font-mono text-xs text-muted-foreground">ref: {error.digest}</p> : null}
      <div className="flex gap-3">
        <Button size="lg" className="rounded-full px-6" onClick={reset}>
          {t("common.retry")}
        </Button>
        <Button asChild size="lg" variant="outline" className="rounded-full px-6">
          <Link href="/">{t("common.backHome")}</Link>
        </Button>
      </div>
    </main>
  );
}
