"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { signInAction } from "../actions";
import { signInSchema } from "../schemas";
import { AuthField, FormAlert, SubmitButton } from "./form-bits";
import { useServerForm } from "./use-server-form";

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const { form, onSubmit, pending, formError } = useServerForm(
    signInSchema,
    signInAction,
    { email: "", password: "", next },
    (data) => {
      router.replace(data?.next ?? "/app");
      router.refresh();
    },
  );
  const errs = form.formState.errors;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {linkError ? <FormAlert>{t("errors.linkInvalid")}</FormAlert> : null}
      {formError ? <FormAlert>{t(`errors.${formError}` as never)}</FormAlert> : null}
      <AuthField label={t("email")} type="email" autoComplete="email" error={errs.email?.message} {...form.register("email")} />
      <div className="space-y-1.5">
        <AuthField
          label={t("password")}
          type="password"
          autoComplete="current-password"
          error={errs.password?.message}
          {...form.register("password")}
        />
        <div className="text-right">
          <Link href="/forgot-password" className="text-sm font-medium text-brand underline-offset-4 hover:underline">
            {t("login.forgot")}
          </Link>
        </div>
      </div>
      <SubmitButton pending={pending}>{t("login.submit")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("login.noAccount")}{" "}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-semibold text-primary underline-offset-4 hover:underline">
          {t("login.register")}
        </Link>
      </p>
    </form>
  );
}
