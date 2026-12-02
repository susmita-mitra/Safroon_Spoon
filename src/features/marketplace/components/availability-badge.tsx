import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, CircleCheck, CircleSlash, Clock } from "lucide-react";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { formatSlot, type Availability } from "../format";

const STYLE: Record<Availability["status"], string> = {
  available_today: "bg-success/12 text-success",
  preorder: "bg-info/12 text-info",
  sold_out: "bg-muted text-muted-foreground",
  closed: "bg-muted text-muted-foreground",
  unavailable: "bg-muted text-muted-foreground",
};
const ICON = { available_today: CircleCheck, preorder: CalendarClock, sold_out: CircleSlash, closed: CircleSlash, unavailable: CircleSlash };

/**
 * Status + earliest slot, rendered in the kitchen's time zone. Shows only the
 * public, computed signal — never stock counts (low stock is a coarse flag).
 */
export async function AvailabilityBadge({
  availability,
  timeZone,
  city,
  showSlot = true,
  className,
}: {
  availability: Availability;
  timeZone: string;
  city?: string | null;
  showSlot?: boolean;
  className?: string;
}) {
  const t = await getTranslations("market.availability");
  const locale = await getLocale();
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const Icon = ICON[availability.status];
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-sm", className)}>
      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold", STYLE[availability.status])}>
        <Icon aria-hidden className="size-3.5" />
        {t(availability.status)}
      </span>
      {availability.low_stock ? (
        <span className="rounded-full bg-warning px-2 py-0.5 text-xs font-bold text-warning-foreground">{t("lowStock")}</span>
      ) : null}
      {showSlot && availability.earliest ? (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <Clock aria-hidden className="size-3.5" />
          {t("earliest", { slot: formatSlot(availability.earliest, timeZone, intl) })}
          {city ? <span className="sr-only"> ({t("localTime", { city })})</span> : null}
        </span>
      ) : null}
    </div>
  );
}
