import { cn } from "@/lib/utils";
import { LogoMark, type LogoMarkVariant } from "./logo-mark";

/**
 * Lockup: mark + "KhaiKhai" (Fraunces) + "AI" chip, optional Bengali line.
 * Text is live HTML so it uses the loaded brand fonts and stays accessible.
 */
export function Wordmark({
  className,
  showBengali = false,
  tone = "default",
  size = "md",
}: {
  className?: string;
  showBengali?: boolean;
  tone?: "default" | "inverse";
  size?: "sm" | "md" | "lg";
}) {
  const markVariant: LogoMarkVariant = "color";
  const markSize = { sm: "size-7", md: "size-9", lg: "size-14" }[size];
  const textSize = { sm: "text-lg", md: "text-2xl", lg: "text-4xl" }[size];
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark variant={markVariant} className={cn(markSize, "shrink-0")} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display font-semibold tracking-tight",
            textSize,
            tone === "inverse" ? "text-surface-inverse-foreground" : "text-primary",
          )}
        >
          KhaiKhai{" "}
          <span
            className={cn(
              "ml-0.5 inline-block translate-y-[-0.12em] rounded-md px-1.5 py-0.5 align-middle font-sans text-[0.5em] font-bold tracking-wider",
              "bg-highlight text-highlight-foreground",
            )}
          >
            AI
          </span>
        </span>
        {showBengali ? (
          <span
            lang="bn"
            className={cn(
              "mt-1 text-[0.8rem] font-medium",
              tone === "inverse" ? "text-surface-inverse-foreground/80" : "text-brand",
            )}
          >
            খাইখাই · খেতে ভালোবাসি!
          </span>
        ) : null}
      </span>
    </span>
  );
}
