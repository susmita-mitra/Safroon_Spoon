"use client";

import { useState, useTransition } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import type { ActionResult, AuthErrorKey } from "../schemas";

/**
 * React Hook Form (client validation, instant feedback) + Server Action
 * (authoritative validation & side effects). Server field errors are mapped back
 * onto RHF fields; form-level errors are returned for an alert.
 */
export function useServerForm<S extends z.ZodType<FieldValues, FieldValues>, R>(
  schema: S,
  action: (input: z.input<S>) => Promise<ActionResult<R>>,
  defaultValues: DefaultValues<z.input<S>>,
  onSuccess: (data: R | undefined) => void,
) {
  const form = useForm<z.input<S>, unknown, z.output<S>>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: "onTouched",
  });
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<AuthErrorKey | null>(null);

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const res = await action(values as z.input<S>);
        if (res.ok) {
          onSuccess(res.data);
          return;
        }
        if (res.fieldErrors && Object.keys(res.fieldErrors).length) {
          for (const [k, msg] of Object.entries(res.fieldErrors)) {
            form.setError(k as Path<z.input<S>>, { message: msg });
          }
        } else {
          setFormError(res.error);
        }
      } catch {
        setFormError("generic");
      }
    });
  });

  return { form, onSubmit, pending, formError };
}
