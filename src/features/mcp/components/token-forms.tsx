"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Copy, KeyRound, Loader2, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createMcpTokenAction, revokeMcpTokenAction, type McpTokenState } from "../actions";

const INIT: McpTokenState = { error: null };

function keep(action: (fd: FormData) => void, after?: () => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
    after?.();
  };
}

export function CreateTokenForm() {
  const t = useTranslations("mcp");
  const te = useTranslations("mcp.errors");
  const [state, action, pending] = useActionState(createMcpTokenAction, INIT);
  const [copied, setCopied] = useState(false);
  const uid = useId();
  return (
    <div className="space-y-4">
      <form key={state.at} onSubmit={keep(action)} className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1 space-y-1">
          <label htmlFor={`${uid}-n`} className="text-sm font-semibold">{t("tokenName")}</label>
          <Input id={`${uid}-n`} name="name" required maxLength={60} placeholder={t("tokenNameHint")} className="h-11 rounded-xl" />
        </div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <KeyRound aria-hidden className="size-4" />}{t("create")}
        </Button>
      </form>
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{te(state.error)}</p> : null}
      {state.token ? (
        <div role="status" className="space-y-2 rounded-2xl bg-secondary/60 p-4">
          <p className="text-sm font-semibold">{t("showOnce")}</p>
          <code className="block break-all rounded-xl bg-card p-3 text-sm ring-1 ring-border">{state.token}</code>
          <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={async () => {
            try { await navigator.clipboard.writeText(state.token!); setCopied(true); } catch { setCopied(false); }
          }}>
            <Copy aria-hidden className="size-4" />{copied ? t("copied") : t("copy")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function RevokeTokenButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations("mcp");
  const te = useTranslations("mcp.errors");
  const [state, action, pending] = useActionState(revokeMcpTokenAction, INIT);
  const [confirming, setConfirming] = useState(false);
  return (
    <form onSubmit={keep(action, () => setConfirming(false))} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {confirming ? (
        <div role="group" aria-label={t("revoke")} className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{t("revokeConfirm", { name })}</span>
          <Button type="submit" size="sm" variant="destructive" disabled={pending} aria-busy={pending} className="rounded-full">
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Ban aria-hidden className="size-4" />}{t("revoke")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} className="rounded-full">{t("keep")}</Button>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)} className="rounded-full">
          <Ban aria-hidden className="size-4" />{t("revoke")}
        </Button>
      )}
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{te(state.error)}</p> : null}
    </form>
  );
}
