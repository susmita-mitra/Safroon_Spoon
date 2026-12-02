"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { MailCheck } from "lucide-react";
import { signUpAction } from "../actions";
import { signUpSchema } from "../schemas";
import { AuthField, FormAlert, SubmitButton } from "./form-bits";
import { useServerForm } from "./use-server-form";

export function RegisterForm() {
  const t = useTranslations("auth");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { form, onSubmit, pending, formError } = useServerForm(
    signUpSchema,
    signUpAction,
    { fullName: "", email: "", password: "" },
    (data) => setSentTo(data?.email ?? ""),
  );
  const errs = form.formState.errors;

  if (sentTo !== null) {
    return (
      <div role="status" className="space-y-4 rounded-2xl bg-success/10 p-6 text-center">
        <MailCheck aria-hidden className="mx-auto size-10 text-success" />
        <h2 className="font-display text-2xl text-primary">{t("register.checkEmailTitle")}</h2>
        <p className="text-foreground/80">{t("register.checkEmailBody", { email: sentTo })}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{t(`errors.${formError}` as never)}</FormAlert> : null}
      <AuthField label={t("fullName")} autoComplete="name" error={errs.fullName?.message} {...form.register("fullName")} />
      <AuthField label={t("email")} type="email" autoComplete="email" error={errs.email?.message} {...form.register("email")} />
      <AuthField
        label={t("password")}
        type="password"
        autoComplete="new-password"
        hint={t("passwordHint")}
        error={errs.password?.message}
        {...form.register("password")}
      />
      <SubmitButton pending={pending}>{t("register.submit")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("register.haveAccount")}{" "}
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t("register.signIn")}
        </Link>
      </p>
    </form>
  );
}
