"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MailCheck } from "lucide-react";
import { forgotPasswordAction, resetPasswordAction } from "../actions";
import { forgotPasswordSchema, resetPasswordSchema } from "../schemas";
import { AuthField, FormAlert, SubmitButton } from "./form-bits";
import { useServerForm } from "./use-server-form";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { form, onSubmit, pending, formError } = useServerForm(
    forgotPasswordSchema,
    forgotPasswordAction,
    { email: "" },
    (data) => setSentTo(data?.email ?? ""),
  );

  if (sentTo !== null) {
    return (
      <div role="status" className="space-y-4 rounded-2xl bg-success/10 p-6 text-center">
        <MailCheck aria-hidden className="mx-auto size-10 text-success" />
        <h2 className="font-display text-2xl text-primary">{t("forgot.sentTitle")}</h2>
        <p className="text-foreground/80">{t("forgot.sentBody", { email: sentTo })}</p>
        <Link href="/login" className="inline-block font-semibold text-primary underline-offset-4 hover:underline">
          {t("forgot.back")}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{t(`errors.${formError}` as never)}</FormAlert> : null}
      <AuthField
        label={t("email")}
        type="email"
        autoComplete="email"
        error={form.formState.errors.email?.message}
        {...form.register("email")}
      />
      <SubmitButton pending={pending}>{t("forgot.submit")}</SubmitButton>
      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t("forgot.back")}
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [done, setDone] = useState(false);
  const { form, onSubmit, pending, formError } = useServerForm(
    resetPasswordSchema,
    resetPasswordAction,
    { password: "" },
    () => {
      setDone(true);
      setTimeout(() => router.replace("/app"), 1200);
    },
  );

  if (done) {
    return (
      <p role="status" className="rounded-2xl bg-success/10 p-6 text-center font-medium text-success">
        {t("reset.done")}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{t(`errors.${formError}` as never)}</FormAlert> : null}
      <AuthField
        label={t("newPassword")}
        type="password"
        autoComplete="new-password"
        hint={t("passwordHint")}
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <SubmitButton pending={pending}>{t("reset.submit")}</SubmitButton>
    </form>
  );
}
