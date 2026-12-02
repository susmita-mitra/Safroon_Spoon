import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";

/** Server-renderable alert (no client JS). */
export function FormAlertStatic({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
