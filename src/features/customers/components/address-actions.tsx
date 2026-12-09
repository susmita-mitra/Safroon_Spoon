"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteAddressAction, setDefaultAddressAction, type ActionState } from "../actions";

/**
 * Edit / make default / delete for one address. Both forms post to Server
 * Actions (they work before hydration). Delete asks for confirmation first when
 * JavaScript is running; without it the single button deletes directly.
 */
export function AddressActions({ id, label, isDefault }: { id: string; label: string; isDefault: boolean }) {
  const t = useTranslations("customers.addresses");
  const te = useTranslations("customers.errors");
  const [defState, defAction, defPending] = useActionState<ActionState, FormData>(setDefaultAddressAction, { error: null });
  const [delState, delAction, delPending] = useActionState<ActionState, FormData>(deleteAddressAction, { error: null });
  const [confirming, setConfirming] = useState(false);
  const error = defState.error ?? delState.error;

  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href={`/app/addresses/${id}`}>
            {t("edit")}
            <span className="sr-only"> {label}</span>
          </Link>
        </Button>
        {!isDefault ? (
          <form action={defAction}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="outline" size="sm" className="rounded-full" disabled={defPending} aria-busy={defPending}>
              {defPending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
              {t("makeDefault")}
              <span className="sr-only"> {label}</span>
            </Button>
          </form>
        ) : null}
        <form
          action={delAction}
          onSubmit={(e) => {
            if (!confirming) {
              e.preventDefault();
              setConfirming(true);
            }
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="id" value={id} />
          <Button
            type="submit"
            variant={confirming ? "destructive" : "ghost"}
            size="sm"
            className="rounded-full"
            disabled={delPending}
            aria-busy={delPending}
          >
            {delPending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
            {confirming ? t("confirmDelete") : t("delete")}
            <span className="sr-only"> {label}</span>
          </Button>
          {confirming && !delPending ? (
            <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setConfirming(false)}>
              {t("keep")}
            </Button>
          ) : null}
        </form>
      </div>
      <p role="status" className={error ? "text-sm font-medium text-destructive" : "sr-only"}>
        {error ? te(error) : confirming ? t("confirmPrompt", { label }) : ""}
      </p>
    </div>
  );
}
