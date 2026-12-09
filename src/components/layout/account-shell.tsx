import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Container, Eyebrow } from "@/components/layout/container";
import { cn } from "@/lib/utils";

/** Page frame for the signed-in account pages under /app (not a dashboard: no 3D, no scroll effects). */
export function AccountShell({
  title,
  eyebrow = "KhaiKhai AI",
  back,
  wide = false,
  children,
}: {
  title: string;
  eyebrow?: string;
  back?: { href: string; label: string };
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="min-h-[80svh] bg-background pt-28 pb-20 lg:pt-36">
      <Container className={cn(wide ? "max-w-6xl" : "max-w-3xl")}>
        {back ? (
          <Link
            href={back.href}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" />
            {back.label}
          </Link>
        ) : null}
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-3 mb-6 font-display text-display-lg text-primary">{title}</h1>
        {children}
      </Container>
    </section>
  );
}
